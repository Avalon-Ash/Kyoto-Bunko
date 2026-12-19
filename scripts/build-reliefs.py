"""Builds a ward's relief atlas from picture + height + normal maps (docs/adr/0035).

  python scripts/build-reliefs.py <ward> <source folder>

reliefs/<ward>.json lists the pieces; the folder holds <piece>.png, <piece>-height.png and <piece>-normal.png, the same
canvas for all three. Writes reliefs/<ward>.avif (4:4:4: the channels are data, and halved
chroma would smear them; a third of the size of lossless WebP) and reliefs/<ward>.js (tiles, outlines, perches).
Atlas, upper half: R, G = surface normal x, z (z points down the picture), B = groove. Lower half, the same layout: R = cover of
the first material, G = cover of the second, B = height.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'src/studies/toji/plate/reliefs'
TILE_H = 640          # texels up a piece: about one per device pixel at the closest zoom
PAD = 8               # empty texels round a tile, so mipmaps do not bleed into the next
GROUND = .05          # heights at or below this are the flat ground
GOLD_FROM, GOLD_TO = .34, .46  # saturation at which a colour turns from silver into gold
FLECK = .012          # gold narrower than this share of the height is a stain of the picture, not foliage
HUE_SIGMA = 9         # source pixels over which the colour is judged
MIN_AREA = .002       # outlines smaller than this share of the tile are left out of the picking map
OUTLINE_W = 72        # cells across the outline grid
DETAIL_SIGMA = .8     # texels: finer than this the metal only glitters
SLOPE_SIGMA = 1.6     # texels of smoothing before the 8-bit height is differentiated


def blur(a, sigma):
    r = max(1, int(sigma * 3))
    k = np.exp(-.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    for axis in (0, 1):
        pad = [(r, r) if i == axis else (0, 0) for i in range(2)]
        a = np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), axis, np.pad(a, pad, 'edge'))
    return a


def spread(a, r, pick):
    """Grey dilation (np.maximum) or erosion (np.minimum) by a diamond of radius r."""
    for _ in range(r):
        p = np.pad(a, 1, 'edge')
        a = pick.reduce([p[1:-1, 1:-1], p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]])
    return a


def simplify(pts, tol):
    if len(pts) < 3:
        return pts
    a, b = np.array(pts[0]), np.array(pts[-1])
    p, d = np.array(pts), b - a
    n = np.hypot(*d)
    dist = np.abs(d[0] * (p[:, 1] - a[1]) - d[1] * (p[:, 0] - a[0])) / n if n > 0 else np.hypot(*(p - a).T)
    i = int(dist.argmax())
    return [pts[0], pts[-1]] if dist[i] <= tol else simplify(pts[:i + 1], tol)[:-1] + simplify(pts[i:], tol)


def outlines(cover):
    """Outer outlines of a cover map, in 0..1 tile coordinates, from a coarse grid."""
    h, w = cover.shape
    gw, gh = OUTLINE_W, max(1, round(OUTLINE_W * h / w))
    grid = np.asarray(Image.fromarray((cover * 255).astype(np.uint8)).resize((gw, gh), Image.BOX)) > 110
    g = np.pad(grid, 1)
    nexts = {}
    for y, x in zip(*np.nonzero(g)):
        for on, a, b in ((g[y - 1, x], (x, y), (x + 1, y)), (g[y, x + 1], (x + 1, y), (x + 1, y + 1)),
                         (g[y + 1, x], (x + 1, y + 1), (x, y + 1)), (g[y, x - 1], (x, y + 1), (x, y))):
            if not on:
                nexts.setdefault(a, []).append(b)
    loops = []
    while nexts:
        at = start = next(iter(nexts))
        loop = [start]
        while True:
            to = nexts[at].pop()
            if not nexts[at]:
                del nexts[at]
            at = to
            if at == start:
                break
            loop.append(at)
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(loop, loop[1:] + loop[:1])) / 2
        if area < MIN_AREA * gw * gh:
            continue
        half = len(loop) // 2
        pts = simplify(loop[:half + 1], .8)[:-1] + simplify(loop[half:] + loop[:1], .8)[:-1]
        if len(pts) >= 3:
            loops.append([[round(float((x - 1) / gw), 4), round(float((y - 1) / gh), 4)] for x, y in pts])
    return loops


def load(path, size=None):
    im = Image.open(path).convert('RGB')
    return np.asarray(im.resize(size, Image.LANCZOS) if size and im.size != size else im, np.float32) / 255


def piece(folder, name, spec):
    color = load(folder / f'{name}.png')
    size = color.shape[1], color.shape[0]
    height, normal = load(folder / f'{name}-height.png', size).mean(2), load(folder / f'{name}-normal.png', size)
    cover = np.clip((height - GROUND) / GROUND, 0, 1)
    # A drawn base line is thinner than any real part of a piece: an opening removes it from the strip it lies in.
    ys = np.nonzero((cover > .5).sum(1) > 4)[0]
    strip = slice(int(ys[-1] - .03 * (ys[-1] - ys[0])), None)
    cover[strip] = np.minimum(cover[strip], spread(spread(cover, 5, np.minimum), 6, np.maximum)[strip])
    ys, xs = np.nonzero((cover > .5).sum(1) > 4)[0], np.nonzero((cover > .5).sum(0) > 4)[0]
    y0, y1, x0, x1 = ys[0], ys[-1] + 1, xs[0], xs[-1] + 1
    # Foliage is one gold cloud with needles raised on it, as Hatsune's is: close the gaps between its needles.
    top, low = color.max(2), color.min(2)
    # Weighted by brightness over a neighbourhood: the brown in a seam of the bark is not gold.
    hue = blur((top - low) * cover, HUE_SIGMA) / np.maximum(blur(top * cover, HUE_SIGMA), .004)
    gold = np.clip((hue - GOLD_FROM) / (GOLD_TO - GOLD_FROM), 0, 1) * cover
    k = round(FLECK * (y1 - y0))
    gold = np.minimum(gold, spread(spread(gold, k, np.minimum), k * 4, np.maximum))
    r = round(spec.get('close', 0) * (y1 - y0))
    leaf = spread(spread(gold, r, np.maximum), r, np.minimum) if r else gold
    leaf = np.clip((leaf - .3) / .4, 0, 1)
    wood = cover * (1 - np.clip(leaf * 2 - 1, 0, 1))
    tw, th = round(TILE_H * (x1 - x0) / (y1 - y0)), TILE_H

    def fit(a, scale=1):
        im = Image.fromarray(np.asarray(a[y0:y1, x0:x1] * scale, np.float32), 'F')
        return np.asarray(im.resize((tw, th), Image.BOX if tw < x1 - x0 else Image.BICUBIC))
    H = fit(height)
    soft = blur(H, SLOPE_SIGMA)
    # Two sources for the slope: the height map gives the body its round, the normal map its bark and needles.
    k = spec['height'] * TILE_H
    dz, dx = np.gradient(soft)
    nx, ny, nz = (blur(fit(normal[:, :, i] * 2 - 1), DETAIL_SIGMA) for i in range(3))
    nz = np.maximum(nz, .25)
    solid = np.clip(np.maximum(fit(cover), fit(leaf)) * 2 - 1, 0, 1)
    sx = (-dx * k + nx / nz * spec.get('detail', 1)) * solid
    sz = (-dz * k - ny / nz * spec.get('detail', 1)) * solid
    n = np.sqrt(sx * sx + sz * sz + 1)
    groove = np.clip((blur(H, 5) - H) * 9, 0, 1) * solid
    up = np.dstack([sx / n * .5 + .5, sz / n * .5 + .5, groove])
    down = np.dstack([fit(leaf), fit(wood), blur(H, 2)])
    foot = np.nonzero(fit(wood)[-round(TILE_H * .02):].max(0) > .5)[0]
    return {'up': up, 'down': down, 'meta': {
        'aspect': round(tw / th, 4), 'foot': round(float((foot[0] + foot[-1]) / 2 / tw), 4), 'height': spec['height'],
        'fills': [outlines(fit(leaf)), outlines(fit(wood))],
        **({'perch': [round((spec['perch'][0] * size[0] - x0) / (x1 - x0), 4), round((spec['perch'][1] * size[1] - y0) / (y1 - y0), 4)]} if 'perch' in spec else {}),
    }}


def main(ward, folder):
    specs = json.loads((OUT / f'{ward}.json').read_text('utf8'))
    built = {name: piece(Path(folder), spec.get('source', name), spec) for name, spec in specs.items()}
    w = sum(b['up'].shape[1] + 2 * PAD for b in built.values())
    half = TILE_H + 2 * PAD
    w, atlas = w + -w % 4, None
    atlas = np.zeros((2 * half, w, 3), np.float32)
    atlas[:half, :, :2] = .5
    x, tiles = PAD, {}
    for name, b in built.items():
        tw = b['up'].shape[1]
        atlas[PAD:PAD + TILE_H, x:x + tw] = b['up']
        atlas[half + PAD:half + PAD + TILE_H, x:x + tw] = b['down']
        r5 = lambda v: round(v, 5)
        tiles[name] = {'tile': [r5(x / w), r5(PAD / (2 * half)), r5(tw / w), r5(TILE_H / (2 * half))], **b['meta']}
        x += tw + 2 * PAD
    Image.fromarray((np.clip(atlas, 0, 1) * 255 + .5).astype(np.uint8)).save(OUT / f'{ward}.avif', quality=80, subsampling='4:4:4', speed=3)
    rows = ',\n'.join(f'  {json.dumps(n)}: {json.dumps(t, separators=(",", ":"))}' for n, t in tiles.items())
    (OUT / f'{ward}.js').write_text('// Generated by scripts/build-reliefs.py; do not edit.\nexport default {\n' + rows + ',\n};\n', 'utf8', newline='\n')
    print(f'{ward}: {w}x{2 * half}, avif {(OUT / f"{ward}.avif").stat().st_size // 1024} KB, js {(OUT / f"{ward}.js").stat().st_size} B')


main(*sys.argv[1:3])
