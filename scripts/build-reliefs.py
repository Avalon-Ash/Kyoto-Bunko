"""Builds a ward's relief atlas from picture + height + normal maps (docs/adr/0035).

  python scripts/build-reliefs.py <ward>[-<season>] <source folder>

reliefs/<ward>.json lists the pieces; the folder holds <sheet>.png, <sheet>-height.png and <sheet>-normal.png, the same canvas
for all three, several pieces to a sheet (box: the piece's part of the canvas). A piece's colours only say which material lies
where: gold, silver, dark (lacquer) or red; mats names the plate's material for each. Writes reliefs/<ward>.avif (4:4:4: the
channels are data, and halved chroma would smear them) and reliefs/<ward>.js (tiles, outlines, perches).
<ward>-<season>.json holds only the fields that differ from <ward>.json in that season (null: not there, field or piece); its atlas is whole.
Atlas, three planes of the same layout one under another: R, G = surface normal x, z (z points down the picture), B = line work,
.5 none, above it a line drawn on in gold (tsukegaki), below it a groove or a line left bare (kakiwari);
cover of gold, silver, dark; height, cover of red, cover of snow.
A sheet that is a picture of the whole lid has `place` ([x, z, width] of the sheet in plate units) in place of h: its pieces are as big as they are drawn, and
`home` in the js is where each one's foot was. density: texels per plate unit, for a piece that can do with fewer.
foot: where along its width a piece stands, when that is not the middle of its lowest row (a low bough reaches the ground beside the trunk; a
bare tree has to stand on the point its leafy one was given).
strokes: a powder piece of brushed lines, cut at half (mat.js, flows).
snowNear: how deep the snow lies at the foot of the piece, when that is nearer than its head (a flight of steps).
thin: a power over 1 thins a powder piece on its slopes and leaves it thick along the ridges, so that the lacquer shows between the grains.
A solid piece's `cells` say where each of its materials lies at all, so that the grid it is raised on leaves out the rest (docs/adr/0066).
"""
import base64
import io
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'src/studies/toji/plate/reliefs'
DENSITY = 3.5         # texels per plate unit: about one per device pixel at the closest zoom
POWDER_DENSITY = .5   # powder has no edge to keep sharp
ATLAS_W, ATLAS_MAX = 2048, 4096  # the largest side every phone we serve can hold
TILE_MAX_H = 880      # texels: leaves room in ATLAS_MAX for a second shelf under the tallest piece
CLASSES = ('gold', 'silver', 'dark', 'red')
COVERS = {'gold': (1, 0), 'silver': (1, 1), 'dark': (1, 2), 'red': (2, 1), 'snow': (2, 2)}  # material: its plane of the atlas and the channel there
PAD = 8               # empty texels round a tile, so mipmaps do not bleed into the next
GROUND = .05          # heights at or below this are the flat ground
GOLD_SAT = .4          # saturation at which a colour turns from silver into gold
RED_SAT, RED_GREEN = .6, .42  # a red: this saturated, with green at most this share of red
DARK = .24            # brightness below which a surface is lacquer
FLECK = .012          # gold narrower than this share of the height is a stain of the picture, not foliage
HUE_SIGMA = 9         # source pixels over which the colour is judged; a building's fine members ask for less (hue)
PERCH_CLEAR = 1.5     # plate units of open ground above a branch for a bird to stand on it
MIN_AREA = .002       # outlines smaller than this share of the tile are left out of the picking map
OUTLINE_W = 72        # cells across the outline grid
DETAIL_SIGMA = .8     # texels: finer than this the metal only glitters
MESH_SIGMA = 5        # texels of smoothing before the height moves the mesh: half a cell of it (CELL in reliefs.js), or its corners spike
SEAM_SIGMA = .9
SNOW_SHARE = .45      # snow covers at most this share of what it lies on, from the top
SNOW_STEP = .1        # a rise of the height this sharp, going down the picture, is the top of something nearer
SNOW_PILE = 1.1       # plate units the blanket stands above what it lies on
ROOF_FROM = .4        # a roof keeps its metal above this share of its slope; the snow has slid to the eaves
LINE_FINE, LINE_WIDE = .55, 3.  # texels: a drawn line is what stands out between these two scales
LINE_DARK = .08        # brightness added to the surroundings, so black lacquer's own noise is no line
LINE_GAIN = 5.        # contrast with its surroundings at which a line is fully one (1 / this)
STROKE_SWELL = .9     # and how much wider than the picture's it is cut each side: a line seen from the chair is under a pixel
STROKE_REACH = 5      # pixels of the picture either side of a brushed line's edge over which its distance is told
SLOPE_SIGMA = 1.6     # texels of smoothing before the 8-bit height is differentiated
CELL_BLOCK = 3        # plate units to a block of `cells`: a cell of the mesh at full size (CELL in reliefs.js), so none is kept for its neighbour's sake
CELL_COVER = 8 / 255  # cover below this is the picture's compression, not material
CELL_REACH = 12       # texels round a block that count as its own: at a phone's width the cover is read from the mipmap of an eighth, whose texel spreads it this far


def blur(a, sigma):
    r = max(1, int(sigma * 3))
    k = np.exp(-.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    for axis in (0, 1):
        pad = [(r, r) if i == axis else (0, 0) for i in range(2)]
        a = np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), axis, np.pad(a, pad, 'edge'))
    return a


def to_edge(inside, reach):
    """How many pixels each point inside lies from the nearest one outside, up to reach."""
    r = int(np.ceil(reach)); h, w = inside.shape
    far, there = np.where(inside, float(reach), 0.), np.pad(inside, r, constant_values=True)
    for i in range(-r, r + 1):
        for j in range(-r, r + 1):
            d = np.hypot(i, j)
            if 0 < d < reach:
                far = np.where(~there[r + i:r + i + h, r + j:r + j + w] & (far > d), d, far)
    return far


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
            loops.append([[round(float((x - 1) / gw), 3), round(float((y - 1) / gh), 3)] for x, y in pts])
    return loops


def load(path, size=None):
    im = Image.open(path).convert('RGB')
    return np.asarray(im.resize(size, Image.LANCZOS) if size and im.size != size else im, np.float32) / 255


def alone(cover, edge):
    """The cover without its neighbours on the sheet: whatever runs out of the cut belongs to another piece."""
    h, w = cover.shape
    gw, gh = 240, max(8, round(240 * h / w))
    grid = np.asarray(Image.fromarray((cover * 255).astype(np.uint8)).resize((gw, gh), Image.BOX)) > edge * 255 * .3
    out = np.zeros_like(grid)
    todo = [(y, x) for y in range(gh) for x in range(gw) if grid[y, x] and (y in (0, gh - 1) or x in (0, gw - 1))]
    while todo:
        y, x = todo.pop()
        if 0 <= y < gh and 0 <= x < gw and grid[y, x] and not out[y, x]:
            out[y, x] = True
            todo += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
    out = np.asarray(Image.fromarray((spread(out.astype(np.float32), 1, np.maximum) * 255).astype(np.uint8)).resize((w, h), Image.NEAREST))
    return np.where(out > 0, 0, cover)


def classify(color, cover, allowed, sigma):
    """One map per class. Colours are weighted by brightness over a neighbourhood: the brown in a seam of the bark is not gold."""
    c = np.dstack([blur(color[:, :, i] * cover, sigma) for i in range(3)]) / np.maximum(blur(cover, sigma), .02)[:, :, None]
    r, g, top, low = c[:, :, 0], c[:, :, 1], c.max(2), c.min(2)
    sat = (top - low) / np.maximum(top, .02)
    label = np.where(sat > GOLD_SAT, 0, 1)
    if 'dark' in allowed:
        label = np.where(top < DARK, 2, label)
    if 'red' in allowed:
        label = np.where((sat > RED_SAT) & (g < RED_GREEN * r) & (top > .2), 3, label)
    # A class the piece does not have falls to its nearest: pale sheen on lacquer is lacquer, pale sheen on gold is gold.
    for i, others in ((1, (2, 0)), (0, (1, 2))):
        if CLASSES[i] not in allowed:
            to = next(o for o in others if CLASSES[o] in allowed)
            label = np.where(label == i, to, label)
    return [(label == i) * cover for i in range(4)]


def snowfall(H, solid, depth, roof, eaves, reach):
    """Where snow lies: on whatever faces the sky, depth texels thick, thinner on a thin thing; and on the lower slope of a roof.
    Under the eaves of a building only what stands out further than the roof above it is snowed on. reach: how deep it may lie in each row."""
    h, w = H.shape
    body, soft, back = solid > .5, blur(H, 3), max(2, round(depth * .3))
    above = lambda a, fill: np.vstack([np.full((back, w), fill, a.dtype), a[:-back]])
    top = body & (~above(body, False) | (soft - above(soft, 0) > SNOW_STEP))
    since, left = np.full((h, w), 1e6), np.zeros((h, w))  # texels below the last top; texels to the next one, or to open ground
    since[0][top[0]] = 0
    for y in range(1, h):
        since[y] = np.where(top[y] & ~top[y - 1], 0, np.where(body[y], since[y - 1] + 1, 1e6))
    for y in range(h - 2, -1, -1):
        left[y] = np.where(body[y] & ~(top[y + 1] & ~top[y]), left[y + 1] + 1, 0)
    snow = since < np.minimum(reach, SNOW_SHARE * (since + left))
    r = round(depth * .5)
    snow = spread(spread(snow.astype(np.float32), r, np.maximum), r, np.minimum) > .5
    if eaves:
        out = np.maximum.accumulate(np.where(body, soft, 0), 0)  # how far whatever is above stands out
        first = np.cumsum(top & ~np.vstack([np.zeros((1, w), bool), top[:-1]]), 0) <= 1
        snow &= first | (soft > np.vstack([np.zeros((round(depth), w)), out[:-round(depth)]]) + .02)
    if roof is not None:
        r = round(depth * .8)
        slope = spread(spread(roof, r, np.minimum), r, np.maximum) > .5
        down, up = np.zeros((h, w)), np.zeros((h, w))
        for y in range(1, h):
            down[y] = np.where(slope[y], down[y - 1] + 1, 0)
        for y in range(h - 2, -1, -1):
            up[y] = np.where(slope[y], up[y + 1] + 1, 0)
        snow |= slope & (down > ROOF_FROM * (down + up))
    return np.clip((blur(snow.astype(np.float32), depth * .3) - .5) * 5 + .5, 0, 1) * solid


def piece(folder, name, spec, sheets):
    sheet = spec['sheet']
    if sheet not in sheets:
        color = load(folder / f'{sheet}.png')
        size = color.shape[1], color.shape[0]
        sheets[sheet] = color, load(folder / f'{sheet}-height.png', size).mean(2), load(folder / f'{sheet}-normal.png', size)
    sh, sw = sheets[sheet][1].shape
    bx = spec.get('box', [0, 0, 1, 1])
    cut = slice(max(0, round((bx[1] - .01) * sh)), round((bx[3] + .01) * sh)), slice(max(0, round((bx[0] - .01) * sw)), round((bx[2] + .01) * sw))
    color, height, normal = (a[cut] for a in sheets[sheet])
    height = height / np.percentile(height, 99.8)
    powder = spec.get('powder', False)
    if powder:  # sprinkled, not cut: the picture's brightness is how thick the powder lies
        lum = blur(color.mean(2), 3)
        cover = np.clip((lum / np.percentile(lum, 98) - .06) / .8, 0, 1) ** spec.get('thin', 1)
        if spec.get('strokes'):  # brushed lines finer than a texel: how far each point is from a line's edge, which a coarse atlas keeps where a cover would blur
            inside = color.mean(2) > .3
            reach = STROKE_REACH + STROKE_SWELL
            cover = np.clip(.5 + (to_edge(inside, reach) - to_edge(~inside, reach) + STROKE_SWELL) / (2 * STROKE_REACH), 0, 1)
    else:
        cover = np.clip((height - GROUND) / GROUND, 0, 1)
    edge = .08 if powder else .5
    if not powder:
        cover = alone(cover, edge)
    ys = np.nonzero((cover > edge).sum(1) > 4)[0]
    if spec.get('line', not powder):
        # A drawn base line is thinner than any real part of a piece: an opening removes it from the strip it lies in.
        strip = slice(int(ys[-1] - .03 * (ys[-1] - ys[0])), None)
        cover[strip] = np.minimum(cover[strip], spread(spread(cover, 5, np.minimum), 6, np.maximum)[strip])
    ys, xs = np.nonzero((cover > edge).sum(1) > 4)[0], np.nonzero((cover > edge).sum(0) > 4)[0]
    y0, y1, x0, x1 = ys[0], ys[-1] + 1, xs[0], xs[-1] + 1
    if 'place' in spec:
        unit = spec['place'][2] / sw
        spec = {**spec, 'h': round((y1 - y0) * unit, 3)}
    cls = [cover, cover * 0, cover * 0, cover * 0] if powder else classify(color, cover, spec['mats'], spec.get('hue', HUE_SIGMA))
    if 'base' in spec:  # a building's silver is its stone base; a pale glint higher up is gold
        top = y0 + round(spec['base'] * (y1 - y0))
        cls[0][:top] += cls[1][:top]
        cls[1][:top] = 0
    if 'close' in spec:
        # Foliage is one gold cloud with needles raised on it, as Hatsune's is: close the gaps between its needles.
        r, k = round(spec['close'] * (y1 - y0)), round(FLECK * (y1 - y0))
        leaf = np.minimum(cls[0], spread(spread(cls[0], k, np.minimum), k * 4, np.maximum))
        leaf = spread(spread(leaf, r, np.maximum), r, np.minimum)
        other = next(i for i in (1, 2) if CLASSES[i] in spec['mats'])
        cls[0], cls[other] = leaf, cover * (1 - np.clip(leaf * 2 - 1, 0, 1))
    wide = spec.get('w', spec['h'] * (x1 - x0) / (y1 - y0) / spec.get('stretch', 1))
    density = min(spec.get('density', DENSITY * (POWDER_DENSITY if powder else 1)), (ATLAS_W - 2 * PAD) / wide, TILE_MAX_H / spec['h'])
    th, tw = round(spec['h'] * density), round(wide * density)

    def fit(a):
        im = Image.fromarray(np.asarray(a[y0:y1, x0:x1], np.float32), 'F')
        return np.asarray(im.resize((tw, th), Image.BOX if tw < x1 - x0 else Image.BICUBIC))
    H = fit(height)
    covers = [fit(c) for c in cls]
    drawn = H * 0
    if not powder:  # the picture's own line work: needles, lattices, shingles; each material is compared with itself, not with its neighbour
        lum, texel = color.mean(2), (y1 - y0) / th
        for c in cls:
            own = blur(c, LINE_WIDE * texel) + 1e-3
            near, wide_ = blur(lum * c, LINE_FINE * texel) / (blur(c, LINE_FINE * texel) + 1e-3), blur(lum * c, LINE_WIDE * texel) / own
            drawn = drawn + fit((near - wide_) / (wide_ + LINE_DARK) * c)
    solid = np.clip(sum(covers) * (4 if powder else 2) - (0 if powder else 1), 0, 1)
    snow = H * 0
    if 'snow' in spec:
        depth = spec['snow'] * density
        roof = None
        if 'roof' in spec:  # [class, from, to, from, to …]: the class its roofs are cut in, and the shares of the height they lie in
            metal, *bands = spec['roof']
            roof = np.zeros_like(H)
            for a, b in zip(bands[::2], bands[1::2]):
                roof[round(a * th):round(b * th)] = covers[CLASSES.index(metal)][round(a * th):round(b * th)]
        reach = np.linspace(depth, spec.get('snowNear', spec['snow']) * density, th)[:, None]
        snow = snowfall(H, solid, depth, roof, spec.get('eaves', roof is not None), reach)
        snow[round(spec.get('snowTo', 1) * th):] = 0  # what stands under a stage or a porch is dry
        H = blur(H, depth * .25) * snow + H * (1 - snow) + np.sqrt(np.clip(blur(snow, depth * .3) * 2 - 1, 0, 1)) * snow * SNOW_PILE / spec['rise']
    # Two sources for the slope: the height map gives the body its round, the normal map its bark and needles.
    k = spec['rise'] * density
    dz, dx = np.gradient(blur(H, SLOPE_SIGMA))
    nx, ny, nz = (blur(fit(normal[:, :, i] * 2 - 1), DETAIL_SIGMA) for i in range(3))
    nz, detail = np.maximum(nz, .25), spec.get('detail', .55) * (1 - snow)
    # Neighbouring materials run under each other by about half a texel, so no gap opens along a seam and it stays smooth.
    if not powder:
        covers = [np.minimum(np.clip(blur(c, SEAM_SIGMA) * 1.6, 0, 1), np.clip(sum(covers), 0, 1)) if CLASSES[i] in spec['mats'] else c * 0 for i, c in enumerate(covers)]
    sx, sz = (-dx * k + nx / nz * detail) * solid, (-dz * k - ny / nz * detail) * solid
    n = np.sqrt(sx * sx + sz * sz + 1)
    groove = np.clip((blur(H, 5) - H) * 9, 0, 1)
    line = (.5 + .5 * np.clip(np.clip(drawn * LINE_GAIN, 0, 1) - np.maximum(groove, np.clip(-drawn * LINE_GAIN, 0, 1)), -1, 1) - .5) * solid + .5
    low = blur(H, MESH_SIGMA)
    covers = [c * (1 - np.clip(snow * 2 - 1, 0, 1)) for c in covers]
    planes = [np.dstack([sx / n * .5 + .5, sz / n * .5 + .5, line]), np.dstack(covers[:3]), np.dstack([low, covers[3], snow])]
    if spec.get('mirror'):
        planes = [p[:, ::-1].copy() for p in planes]
        planes[0][:, :, 0] = 1 - planes[0][:, :, 0]
        solid, low = solid[:, ::-1], low[:, ::-1]
    foot = np.nonzero(solid[-max(2, round(th * .02)):].max(0) > .5)[0]
    meta = {'h': spec['h'], 'aspect': round(tw / th, 4), 'foot': .5 if powder else spec['foot'] if 'foot' in spec else round(float((foot[0] + foot[-1]) / 2 / tw), 4), 'rise': spec['rise'],
            'mats': {**spec['mats'], **({'snow': 'rankaku'} if 'snow' in spec else {})}, 'fills': [], **({'powder': True} if powder else {}), **({'bands': spec['bands']} if 'bands' in spec else {}), **({'kiri': spec['kiri']} if 'kiri' in spec else {})}
    if 'place' in spec:
        meta['home'] = [round(float(spec['place'][0] + (cut[1].start + x0 + meta['foot'] * (x1 - x0)) * unit), 2), round(float(spec['place'][1] + (cut[0].start + y1) * unit), 2)]
    cuts = [0, *spec.get('bands', []), 1]
    for a, b in zip(cuts, cuts[1:]):
        band = solid.copy()
        band[:round(a * th)] = band[round(b * th):] = 0
        meta['fills'].append(outlines(band))
    if 'perch' in spec:
        # The nearest bare top edge of a branch to the point asked for.
        wood, up = covers[CLASSES.index(spec.get('wood', 'silver'))], round(PERCH_CLEAR * density)
        bare = np.zeros_like(wood, bool)
        bare[up:] = (wood[up:] > .8) & (sum(covers)[:-up] < .2)
        zs, xs = np.nonzero(bare)
        i = np.argmin((xs / tw - spec['perch'][0]) ** 2 * spec['h'] ** 2 * (tw / th) ** 2 + (zs / th - spec['perch'][1]) ** 2 * spec['h'] ** 2)
        meta['perch'] = [round(float(xs[i] / tw), 4), round(float(zs[i] / th), 4), round(float(low[zs[i], xs[i]]), 3)]
    return {'planes': planes, 'meta': meta}


def cells(atlas, tiles):
    """For each solid piece, the blocks in which each of its materials lies: a bit each, row by row, in base64. Read off the picture as the page will."""
    H, W = atlas.shape[0] // 3, atlas.shape[1]
    for t in tiles.values():
        if t.get('powder'):
            continue
        u, v, du, dv = t['tile']
        x, y, w, h = round(u * W), round(v * 3 * H), round(du * W), round(dv * 3 * H)
        cols, rows = max(1, round(t['h'] * t['aspect'] / CELL_BLOCK)), max(1, round(t['h'] / CELL_BLOCK))
        t['cells'] = {'grid': [cols, rows]}
        for name in t['mats']:
            plane, channel = COVERS[name]
            there = atlas[plane * H:(plane + 1) * H, :, channel] >= CELL_COVER * 255
            bits = [there[max(0, y + h * j // rows - CELL_REACH):y - -h * (j + 1) // rows + CELL_REACH, max(0, x + w * i // cols - CELL_REACH):x - -w * (i + 1) // cols + CELL_REACH].any()
                    for j in range(rows) for i in range(cols)]
            t['cells'][name] = base64.b64encode(np.packbits(bits).tobytes()).decode()


def shelves(sizes):
    """Where each tile (width, height, room included) lies: the tallest first, left to right in rows."""
    x = y = shelf = 0
    at = {}
    for name, (w, h) in sorted(sizes.items(), key=lambda kv: -kv[1][1]):
        if x + w > ATLAS_W:
            x, y, shelf = 0, y + shelf, 0
        at[name] = x, y
        x, shelf = x + w, max(shelf, h)
    return at, y + shelf


def skyline(sizes):
    """The same, each tile dropped where it comes to lie highest up the picture: for a ward whose rows would leave too much empty beside a tall piece.
    Laid in a few orders, the one that ends highest is kept."""
    return min((drop(sizes, size) for size in (lambda s: s[1], lambda s: s[0], lambda s: s[0] * s[1], max)), key=lambda laid: laid[1])


def drop(sizes, size):
    line, at = [(0, 0, ATLAS_W)], {}  # (x, y, width): the lower edge of what is laid so far
    for name, (w, h) in sorted(sizes.items(), key=lambda kv: -size(kv[1])):
        spots = [(max(y for a, y, n in line if a < x + w and a + n > x), x) for x, _, _ in line if x + w <= ATLAS_W]
        y, x = min(spots)
        at[name] = x, y
        rest = [(a, b, n) for a0, b, n0 in line for a, n in ((a0, min(a0 + n0, x) - a0), (max(a0, x + w), a0 + n0 - max(a0, x + w))) if n > 0]
        line = sorted([*rest, (x, y + h, w)])
    return at, max(y for _, y, _ in line)


def main(ward, folder):
    read = lambda name: json.loads((OUT / f'{name}.json').read_text('utf8'))
    base, _, season = ward.partition('-')
    specs, sheets = read(base), {}
    for name, changes in (read(ward) if season else {}).items():
        specs[name] = changes and {key: value for key, value in {**specs[name], **changes}.items() if value is not None}
    specs = {name: spec for name, spec in specs.items() if spec}
    built = {name: piece(Path(folder), name, spec, sheets) for name, spec in specs.items()}
    room = {name: (b['planes'][0].shape[1] + 2 * PAD, b['planes'][0].shape[0] + 2 * PAD) for name, b in built.items()}
    at, H = shelves(room)
    if 3 * H > ATLAS_MAX:
        at, H = skyline(room)
    at = {name: (x + PAD, y + PAD) for name, (x, y) in at.items()}
    W = ATLAS_W if any(y > PAD for _, y in at.values()) else -(-(PAD + sum(w for w, _ in room.values())) // 4) * 4
    assert 3 * H <= ATLAS_MAX, f'{ward}: atlas {3 * H} tall'
    atlas = np.zeros((3 * H, W, 3), np.float32)
    atlas[:H] = .5
    tiles = {}
    for name, b in built.items():
        x, y = at[name]
        for i, p in enumerate(b['planes']):
            atlas[i * H + y:i * H + y + p.shape[0], x:x + p.shape[1]] = p
        h, w = b['planes'][0].shape[:2]
        tiles[name] = {'tile': [round(v, 5) for v in (x / W, y / (3 * H), w / W, h / (3 * H))], **b['meta']}
    picture = io.BytesIO()
    Image.fromarray((np.clip(atlas, 0, 1) * 255 + .5).astype(np.uint8)).save(picture, 'AVIF', quality=80, subsampling='4:4:4', speed=4)
    (OUT / f'{ward}.avif').write_bytes(picture.getvalue())
    cells(np.asarray(Image.open(picture).convert('RGB')), tiles)
    rows = ',\n'.join(f'  {json.dumps(n)}: {json.dumps(t, separators=(",", ":"))}' for n, t in tiles.items())
    (OUT / f'{ward}.js').write_text('// Generated by scripts/build-reliefs.py; do not edit.\nexport default {\n' + rows + ',\n};\n', 'utf8', newline='\n')
    print(f'{ward}: {W}x{3 * H}, avif {(OUT / f"{ward}.avif").stat().st_size // 1024} KB, js {(OUT / f"{ward}.js").stat().st_size} B')


main(*sys.argv[1:3])
