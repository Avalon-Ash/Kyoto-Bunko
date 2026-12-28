"""The visitor's lamp on the room, worked out as the page's shader does it (docs/adr/0054; src/studies/toji/plate/): the same data (plate/room/bare.*) and
the same sums, in NumPy, against what hand.py traced. It is what the shader is written from, and tells which term is off when the two part.
Shares: what the model gives over what was traced, 1.00 when alike; first the light itself, then what it adds to the night's picture as shown.
Run after hand.py (any Python with NumPy and Pillow; the site's numbers come from scripts/room-places.mjs):
    python tools/box-trace/hand_model.py [--trace .shots/hand-candle/trace] [--bare <folder>] [--layout wide|tall] [--season autumn] [--without term ...]
--bare: where bake-room.py --bare put its files, if not in plate/room/; hand.py is told the same.
With --live <folder of hand-live.mjs>, the page itself against the trace: what the lamp adds on the screen, of 255, and the page's share of it.
"""
import argparse, json, re, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ROOM_DIR = ROOT / 'src/studies/toji/plate/room'
LUMA = np.array((.2126, .7152, .0722))
SHRINK, SKIP = 2, 2                       # the trace is half the picture's size (hand.py), and every other pixel of that is enough
TERMS = ('box', 'candlestick', 'lattice', 'film', 'mirror', 'relief')  # relief: what changes over a board; without it each has the means of its finish
FLAME_WIDENS = .4                         # of (its half size / its distance)^2, added to a film's alpha^2: a flame is no point (fitted at three places, checked at a fourth and on `tall`)
LEAF_PAPER = .82                          # of a leaf of the shoji, the share that is paper: 402 of its 450 mm less three kumiko of 6, and between those across 144 of 150 (bake-room.py STILE, KUMIKO, KUMIKO_UP)
WOOD_BLUR, WOOD_SPREAD = 2., .5           # the leaf in the wood under the film, by how wide the fibres' lobe is at the leaf: its edges blurred over so many of that; so much of its square added to the lamp's distance squared, for the lit patch (tried against the leaf summed piece by piece, at three places and on `tall`)
STEPS, THICK, CLEAR = 12, 16., 1.         # of the walk from a point of the shoji out to the front of the sill: steps; how deep a stick is along the view, and how far under it counts, plate units

unit = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True)
dot = lambda a, b: (a * b).sum(-1)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
linear = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
encoded = lambda c: np.clip(c, 0, 1) ** .4545


def site():
    out = json.loads(subprocess.run(['node', str(ROOT / 'scripts/room-places.mjs')], capture_output=True, text=True, encoding='utf8', check=True, cwd=ROOT).stdout)
    code = "import('./src/studies/toji/plate/room.js').then(m=>console.log(JSON.stringify(m.CANDLESTICK)))"
    out['sticks'] = json.loads(subprocess.run(['node', '-e', code], capture_output=True, text=True, encoding='utf8', check=True, cwd=ROOT).stdout)
    out.update({k: out['room'][k] for k in ('lamp', 'hand')}); out['candle'] = out['room']['candle']['at']
    return out


def between(picture, u, v):
    """A picture as the graphics card takes it: between the four texels round each place."""
    h, w = picture.shape[:2]; x, y = np.clip(u * w - .5, 0, w - 1), np.clip(v * h - .5, 0, h - 1)
    c, r = np.minimum(x.astype(int), w - 2), np.minimum(y.astype(int), h - 2); f, g = (x - c)[..., None], (y - r)[..., None]
    return (picture[r, c] * (1 - f) + picture[r, c + 1] * f) * (1 - g) + (picture[r + 1, c] * (1 - f) + picture[r + 1, c + 1] * f) * g


def fresnel(c, ior):
    g = np.sqrt(ior * ior - 1 + c * c); a, b = (g - c) / (g + c), (c * (g + c) - 1) / (c * (g - c) + 1)
    return .5 * a * a * (1 + b * b)


# The film on the wood, function for function as room-hand.js has it: filmAt, underFilm, coatSpec, fibreSpec, filmLight, shojiMirror. its: the finish (bare.json), a number or an
# array for each of its keys; eye: toward the eye, the same everywhere; flame: half the lamp's size.
KEYS = ('alpha', 'ior', 'share', 'along', 'across', 'gain')
along_ = lambda v, n: unit(v - n * dot(v, n)[..., None])


def film_at(its, texel, n, grain, relief):
    """The film at a point: its normal, along and across its grain, and its finish there. texel: of bare.relief (bake-room.py relief_picture), 0 to 1; relief: how it is read (bare.json)."""
    told = (texel * 255 / relief['even'] - 1) * relief['span']  # the tilt; how much rougher than the finish; how much more of it is the fibres'
    along = along_(grain, n); own = unit(n - told[..., :1] * np.cross(along, n)); u = along_(along, own)
    return own, u, np.cross(u, own), {**its, 'alpha': its['alpha'] * (1 + told[..., 1]) ** 2, 'share': np.minimum(its['share'] * (1 + told[..., 2]), 1)}


def under_film(nl, nv, vh, alpha):
    """Under its film wood is not quite matte: darker at a slant, and brighter back toward the light (Burley 2012, as Mitsuba's principled has it)."""
    slant = lambda x: np.clip(1 - x, 0, 1) ** 5
    fl, fv, back = slant(nl), slant(nv), 2 * np.sqrt(alpha) * vh * vh
    return (1 - .5 * fl) * (1 - .5 * fv) + back * (fl + fv + fl * fv * (back - 1))


def coat_spec(nh, nl, nv, vh, d2, alpha, ior, flame):
    alpha2, wide = alpha ** 2, alpha ** 2 + FLAME_WIDENS * flame ** 2 / d2
    masked = lambda x: 2 * x / (x + np.sqrt(alpha2 + (1 - alpha2) * x * x))
    return wide / (np.pi * (nh * nh * (wide - 1) + 1) ** 2) * fresnel(vh, ior) * masked(nv) * masked(np.maximum(nl, 1e-3)) / (4 * nv)


def fibre_spec(film, l, half, nh, nl, nv, eye):
    """The wood's fibres shine along themselves."""
    _, u, v, its = film; a, c = np.maximum(its['along'], 1e-3), np.maximum(its['across'], 1e-3)  # any number does where there are none
    lean = lambda w, up: (np.sqrt(1 + ((a * dot(w, u)) ** 2 + (c * dot(w, v)) ** 2) / np.maximum(up, 1e-3) ** 2) - 1) / 2
    spread = 1 / (np.pi * a * c * ((dot(half, u) / a) ** 2 + (dot(half, v) / c) ** 2 + nh ** 2) ** 2)
    return spread / ((1 + lean(eye, nv)) * (1 + lean(l, nl))) / (4 * nv)


def film_light(film, albedo, l, d2, strikes, eye, flame):
    n, _, _, its = film; half = unit(l + eye); share = its['share']
    nl, nv, nh, vh = np.maximum(dot(n, l), 0), np.maximum(dot(n, eye), 1e-3), dot(n, half), np.maximum(dot(half, eye), 0)
    matte = albedo * (nl * (1 - share) * under_film(nl, nv, vh, its['alpha']))[..., None]
    shine = ((1 - share) * coat_spec(nh, nl, nv, vh, d2, its['alpha'], its['ior'], flame))[..., None]
    shine = shine + np.minimum(np.asarray(its['gain'])[..., None] * albedo, 1) * (share * fibre_spec(film, l, half, nh, nl, nv, eye))[..., None]
    return np.asarray(strikes)[..., None] * (matte + np.pi * shine)


def shoji_mirror(film, albedo, at, lamp, falls, eye, leaf):
    """The lit shoji in the desk: sharp in its film; and in the wood under it, whose fibres and own colour throw back a wide patch of it, taken as one lobe as wide as the
    fibres' (against the leaf summed piece by piece: .8 to 1.5 of it). falls: the lamp's light at a distance, squared; leaf: bare.json `shoji`."""
    n, _, _, its = film; share = its['share']; nv = np.maximum(dot(n, eye), 1e-3); back = 2 * nv[..., None] * n - eye
    k = (leaf['z'] - at[..., 2]) / np.minimum(back[..., 2], -1e-3); q = at + back * k[..., None]; to = lamp - q; e2 = dot(to, to); wide = its['across'] * 2 * k

    def glow(blur, e2):  # the leaf where the desk looks at it, blurred so far, its lit patch with it
        edge = smooth(-1, 1, (leaf['right'] - q[..., 0]) / blur) * smooth(-1, 1, (q[..., 1] - leaf['foot']) / blur)
        return falls(e2) * np.maximum(to[..., 2], 0) / np.sqrt(e2) * edge * LEAF_PAPER

    sharp = glow(np.maximum(its['alpha'] * 2 * k, 1), e2) * fresnel(nv, its['ior']) * (1 - share)
    wood = np.minimum(np.asarray(its['gain'])[..., None] * albedo, 1) * np.asarray(share)[..., None] + albedo * np.asarray(1 - share)[..., None]
    return (sharp[..., None] + wood * glow(np.maximum(WOOD_BLUR * wide, 1), e2 + WOOD_SPREAD * wide ** 2)[..., None]) * leaf['color']


def sums(asked):
    """The film's light at single points, to which scripts/room-hand.test.mjs holds the shader's own functions. asked: bare.json's tables (bare), toward the eye (eye), the
    lamp (flame, spread, bright), and points: the number of a plane, the texel of bare.relief, the wood's colour, the place and the lamp's."""
    bare, eye, out = asked['bare'], np.array(asked['eye']), []
    falls = lambda d2: asked['bright'] * asked['spread'] / (asked['spread'] + d2)
    for plane, texel, albedo, at, lamp in asked['points']:
        its = {k: bare['finishes'][bare['finish'][plane]].get(k, 0.) for k in KEYS}; at, lamp = np.array(at, float), np.array(lamp, float); to = lamp - at; d2 = dot(to, to)
        film = film_at(its, np.array(texel), np.array(bare['planes'][plane][:3]), np.eye(3)[bare['grain'][plane]], bare['relief'])
        out.append((film_light(film, np.array(albedo), to / np.sqrt(d2), d2, falls(d2), eye, asked['flame']) + (its['share'] > 0) * shoji_mirror(film, np.array(albedo), at, lamp, falls, eye, bare['shoji'])).tolist())
    return out


class Model:
    def __init__(self, layout, season, bare=ROOM_DIR, skip=SKIP):
        self.site = s = site(); slot = s['steady']['night']; self.bare = json.loads((bare / 'bare.json').read_text('utf8'))
        self.all_ids = np.asarray(Image.open(bare / f'bare.plane.{layout}.png')); self.planes = np.array(self.bare['planes'])
        pick = lambda a: a[SHRINK // 2::SHRINK * skip, SHRINK // 2::SHRINK * skip]
        self.ids = pick(self.all_ids)
        self.albedo = linear(pick(np.asarray(Image.open(bare / f'bare.albedo.{layout}.avif').convert('RGB'))) / 255)
        self.under = linear(pick(np.asarray(Image.open(ROOM_DIR / f'{season}.night.{slot}.{layout}.avif').convert('RGB'))) / 255)
        self.curve = json.loads((ROOM_DIR / 'box/box.json').read_text('utf8'))['calibration'][season]['night'][slot]['curve']
        eye, target, up = np.array(s['eye'], float), np.array(s['target'], float), np.array((0., 1, 0))
        self.view = unit(target - eye); self.right = unit(np.cross(self.view, up)); self.up = np.cross(self.right, self.view)
        self.ref, self.size = s['ref'][layout], np.array(self.all_ids.shape[::-1])
        self.middle = target + self.up * self.ref['y']
        h, w = self.ids.shape; step = SHRINK * skip
        c, r = np.meshgrid((np.arange(w) * step + SHRINK // 2 + .5) / self.size[0], (np.arange(h) * step + SHRINK // 2 + .5) / self.size[1])
        self.ray = self.middle + ((c - .5) * self.ref['w'])[..., None] * self.right + ((.5 - r) * self.ref['h'])[..., None] * self.up
        self.n, d = self.planes[self.ids][..., :3], self.planes[self.ids][..., 3]
        self.lit = self.ids > 0
        self.at = self.ray + ((d - dot(self.n, self.ray)) / np.where(self.lit, self.n @ self.view, -1))[..., None] * self.view
        self.color = np.array([int(s['lamp']['color'][i:i + 2], 16) / 255 for i in (1, 3, 5)]) ** 2.2
        self.finish = np.array(self.bare['finish'])[self.ids]
        self.its = {k: np.array([f.get(k, 0.) for f in self.bare['finishes']])[self.finish] for k in KEYS}
        c, r = np.meshgrid((np.arange(w) * step + SHRINK / 2) / self.size[0], (np.arange(h) * step + SHRINK / 2) / self.size[1])  # the middle of what was traced as one pixel
        self.told = between(np.asarray(Image.open(bare / f'bare.relief.{layout}.avif').convert('RGB')) / 255, c, r)
        self.grain = np.eye(3)[np.array(self.bare['grain'])[self.ids]]

    def surface(self, q):
        """How far along the view the picture's surface is from the points q, less than 0 where they are behind it; 0 at none."""
        d = q - self.middle
        c = np.clip(((d @ self.right / self.ref['w'] + .5) * self.size[0]).astype(int), 0, self.size[0] - 1)
        r = np.clip(((.5 - d @ self.up / self.ref['h']) * self.size[1]).astype(int), 0, self.size[1] - 1)
        k = self.all_ids[r, c]; p = self.planes[k]
        return np.where(k > 0, (p[..., 3] - dot(p[..., :3], q)) / np.where(k > 0, p[..., :3] @ self.view, 1), 0)

    def box(self, lamp, part):
        """ground-shadow.js shutOut, its heights counted from the point that is lit and not from the paper; what is over the box is never shut out."""
        to, soft = lamp - self.at, self.site_flame / np.maximum(lamp[1] - self.at[..., 1], 1e-3)
        low, high = np.maximum(part['foot'] - self.at[..., 1], .01), np.maximum(part['top'] - self.at[..., 1], .01)
        slope = to[..., [0, 2]] / np.maximum(to[..., 1:2], 1e-3); half = np.array((part['halfW'], part['halfH'])); g = self.at[..., [0, 2]]
        p, q = np.concatenate([half - g, half + g], -1) / soft[..., None], np.concatenate([-slope, slope], -1) / soft[..., None]
        w0, w1, t = 1 / high, np.maximum(1 / low, 1 / high), np.full(self.ids.shape, 1e5)
        for i in range(4):
            t = np.minimum(t, p[..., i] * np.where(p[..., i] > 0, w1, w0) + q[..., i])
            for j in range(4):
                cross = (p[..., i] > 0) & (p[..., j] < 0); w = (q[..., j] - q[..., i]) / np.where(cross, p[..., i] - p[..., j], 1)
                t = np.where(cross & (w > w0) & (w < w1), np.minimum(t, p[..., i] * w + q[..., i]), t)
        return np.where((self.at[..., 1] < part['top']) & (to[..., 1] > 0), smooth(-1, 1, t), 0)

    def candlestick(self, lamp):
        """The rounds of CANDLESTICK all stand on one line: where the ray passes it nearest, the one that is that high."""
        foot = np.array(self.site['candle'])[[0, 2]]; stand = self.site['shoin']['stand']
        to = lamp - self.at; flat = to[..., [0, 2]]; k = np.clip(dot(foot - self.at[..., [0, 2]], flat) / np.maximum(dot(flat, flat), 1e-3), 0, 1)
        off = np.linalg.norm(self.at[..., [0, 2]] + flat * k[..., None] - foot, axis=-1); high = (self.at[..., 1] + to[..., 1] * k - self.site['paperY']) / stand
        soft, out = np.maximum(self.site_flame * k, .5), np.zeros(self.ids.shape)
        for r, low, top in self.site['sticks']:
            out = np.maximum(out, np.where((high >= low) & (high <= top), np.clip((r * stand + soft - off) / (2 * soft), 0, 1) * np.minimum(1, r * stand / soft), 0))
        return out * ((k > 0) & (k < 1))

    def lattice(self, lamp):
        """What stands out from the shoji's paper keeps the light off it: walked out to the front of the sill over the picture's own planes."""
        front = self.site['shoin']['window']['z']; to = lamp - self.at; out = np.zeros(self.ids.shape, bool)
        there = self.lit & (self.ids != 1) & (self.at[..., 2] < front - 1) & (to[..., 2] > 0)
        end = np.clip((front - self.at[..., 2]) / np.maximum(to[..., 2], 1e-3), 0, 1)
        for i in range(STEPS):
            t = self.surface(self.at + to * (end * (i + .5) / STEPS)[..., None]); out |= there & (t < -CLEAR) & (t > -THICK)
        return out

    def light(self, lamp, terms=TERMS, square=False):
        """What the lamp's light sends to each pixel, linear. square: falling off with the square of the distance, as the trace has it; the page's lamp is softer near by."""
        site, eye = self.site, -self.view
        self.site_flame = flame = site['hand']['flame']; spread, bright = site['lamp']['spread'], site['hand']['bright']
        falls = lambda d2: bright * spread / (d2 if square else spread + d2)
        to = lamp - self.at; d2 = dot(to, to); l = to / np.sqrt(d2)[..., None]; faces = dot(self.n, l) > 0
        seen = np.ones(self.ids.shape)
        if 'box' in terms: seen *= 1 - np.maximum(*(self.box(lamp, site['box'][k]) for k in ('body', 'lid')))
        if 'candlestick' in terms: seen *= 1 - self.candlestick(lamp)
        if 'lattice' in terms: seen *= ~self.lattice(lamp)
        strikes = falls(d2) * seen * faces             # irradiance over pi, on a face square to it
        out = self.albedo * (strikes * dot(self.n, l))[..., None]
        if 'film' in terms:
            m = self.its['ior'] > 0; its = {k: v[m] for k, v in self.its.items()}; told = self.told[m] if 'relief' in terms else np.full((m.sum(), 3), self.bare['relief']['even'] / 255)
            film = film_at(its, told, self.n[m], self.grain[m], self.bare['relief']); eyes = np.broadcast_to(eye, film[0].shape)
            out[m] = film_light(film, self.albedo[m], l[m], d2[m], strikes[m], eyes, flame)
            if 'mirror' in terms: out[m] += (its['share'] > 0)[..., None] * shoji_mirror(film, self.albedo[m], self.at[m], lamp, falls, eyes, self.bare['shoji'])
        return out * self.color * self.lit[..., None]

    def shown(self, add):
        """What `add` more light puts on the night's picture, in encoded colour: the picture is taken back to the light it was developed from (three-pack.js kyotoDeveloped)."""
        bend, scale, shoulder, hue = self.curve; foot, slope = bend / (1 + shoulder * bend), (1 + shoulder * bend) ** -2
        was = np.where(self.under <= foot, self.under / (1 - shoulder * np.minimum(self.under, foot)), bend + scale * (np.exp((np.maximum(self.under, foot) - foot) / (slope * scale)) - 1))
        def developed(c):
            tell = lambda x: np.minimum(np.where(x <= bend, x / (1 + shoulder * x), foot + slope * scale * np.log1p(np.maximum(x - bend, 0) / scale)), 1)
            most = np.maximum(c.max(-1, keepdims=True), 1e-6)
            return (1 - hue) * tell(c) + hue * c * tell(most) / most
        return encoded(developed(was + add)) - encoded(developed(was))


def on_page(model, live, name, want, clear, kinds):
    """The page's picture (hand-live.mjs) less the one without the lamp, against `want` (the light, linear) at the same points of the room."""
    if not (live / f'{name}.png').exists(): return
    info = json.loads((live / 'live.json').read_text('utf8')); page = lambda n: np.asarray(Image.open(live / f'{n}.png').convert('RGB'), float) / 255
    (left, top, w, h), (sx, sy, sw, sh), away, (rows, cols), step = info['picture'], info['stage'], page('away'), model.ids.shape, SHRINK * SKIP
    x, y = np.meshgrid(left + (np.arange(cols) * step + SHRINK // 2 + .5) / model.size[0] * w, top + (np.arange(rows) * step + SHRINK // 2 + .5) / model.size[1] * h)
    inside = (x > sx + 2) & (x < sx + sw - 2) & (y > sy + 2) & (y < min(sy + sh, away.shape[0]) - 2)
    at = np.clip(y.astype(int), 0, away.shape[0] - 1), np.clip(x.astype(int), 0, away.shape[1] - 1)
    hold, rule = np.ones(x.shape), model.site['hand']  # the lamp holds back from the words (ground-shadow.js readHold)
    for a, b, c, d in info['read']:
        off = np.hypot(np.maximum(np.maximum(a + sx - x, x - c - sx), 0), np.maximum(np.maximum(b + sy - y, y - d - sy), 0)); hold *= rule['read'] + (1 - rule['read']) * smooth(0, rule['clear'], off)
    same = np.zeros(x.shape, bool); i = model.ids; same[1:-1, 1:-1] = np.all([i[1:-1, 1:-1] == o for o in (i[:-2, 1:-1], i[2:, 1:-1], i[1:-1, :-2], i[1:-1, 2:])], 0)  # the page's pixels straddle an edge
    bare = np.abs(away[at] - encoded(model.under)).max(-1) < .12  # not behind the box
    a, b, line = model.shown(want * hold[..., None]) @ LUMA * 255, ((page(name) - away)[at]) @ LUMA * 255, []
    for kind, m in kinds.items():
        m = m & inside & clear & same & bare
        if m.sum() < 50: continue
        hi = a[m] >= np.percentile(a[m], 90)
        line.append(f'{kind} {a[m].mean():.1f} x{b[m].mean() / a[m].mean():.2f}, brightest tenth {a[m][hi].mean():.1f} x{b[m][hi].mean() / a[m][hi].mean():.2f}, off by {np.abs(a[m] - b[m]).mean():.1f}')
    print(f'{name:10s} page  | ' + ' | '.join(line), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--trace', type=Path, default=ROOT / '.shots/hand-candle/trace')
    parser.add_argument('--layout', choices=('wide', 'tall'), default='wide')
    parser.add_argument('--bare', type=Path, default=ROOM_DIR)
    parser.add_argument('--season', default='autumn')
    parser.add_argument('--without', nargs='*', default=[], choices=TERMS)
    parser.add_argument('--live', type=Path)
    parser.add_argument('--sums', action='store_true', help='of the points asked for on stdin (sums), and nothing else')
    args = parser.parse_args()
    if args.sums: return print(json.dumps(sums(json.load(sys.stdin))))
    model, terms, rows = Model(args.layout, args.season, args.bare), [t for t in TERMS if t not in args.without], []
    places = eval(re.search(r'^HANDS = (\{.*?\})', (Path(__file__).parent / 'hand.py').read_text('utf8'), re.M | re.S)[1])
    leaf = np.abs(model.n[..., 2] - 1) < 1e-3
    kinds = {'desk': model.ids == 1, 'sill': (model.n[..., 1] > .9) & (model.finish > 0) & (model.at[..., 1] < 0) & (model.ids != 1), 'shoji': leaf & (model.finish == 0) & model.lit,
             'frame': leaf & (model.finish > 0)}
    for name, (x, z) in places.items():
        if not (args.trace / f'{name}.npz').exists(): continue
        lamp = np.array((x, model.site['lamp']['height'], z)); h, w = model.ids.shape
        full = np.load(args.trace / f'{name}.npz')['full'][::SKIP, ::SKIP][:h, :w].astype(float)
        d2 = dot(lamp - model.at, lamp - model.at); spread = model.site['lamp']['spread']
        soft = np.nan_to_num(full) * (d2 / (spread + d2))[..., None]
        away = lamp - model.ray; clear = np.linalg.norm(away - (away @ model.view)[..., None] * model.view, axis=-1) > 1.5 * model.site['hand']['flame']  # the traced flame is seen itself
        if args.live: on_page(model, args.live, name, np.where(model.lit[..., None], soft, 0), clear, kinds); continue
        mine = model.light(lamp, terms); pairs = {'light': (soft, mine), 'shown': (model.shown(soft), model.shown(mine))}
        for what, (a, b) in pairs.items():
            line = []
            for kind, m in kinds.items():
                m = m & clear; u, v = (a @ LUMA)[m], (b @ LUMA)[m]
                if not len(u): continue
                top = u >= np.percentile(u, 90); line.append(f'{kind} {u.mean():.4f} x{v.mean() / u.mean():.2f}, brightest tenth {u[top].mean():.3f} x{v[top].mean() / u[top].mean():.2f}')
            print(f'{name:10s} {what:5s} | ' + ' | '.join(line), flush=True)
        rows.append(np.hstack([np.clip(encoded(model.under) + model.shown(v), 0, 1) for v in (np.where(model.lit[..., None], soft, 0), mine)]))
    if rows: Image.fromarray((np.vstack(rows) * 255 + .5).astype(np.uint8)).save(args.trace / f'model.{args.layout}.png')


if __name__ == '__main__':
    main()
