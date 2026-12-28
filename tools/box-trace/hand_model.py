"""The visitor's lamp on the room, worked out as the page's shader does it (docs/adr/0054; src/studies/toji/plate/): the same data (plate/room/bare.*) and
the same sums, in NumPy, against what hand.py traced. It is what the shader is written from, and tells which term is off when the two part.
Shares: what the model gives over what was traced, 1.00 when alike; first the light itself, then what it adds to the night's picture as shown.
Run after hand.py (any Python with NumPy and Pillow; the site's numbers come from scripts/room-places.mjs):
    python tools/box-trace/hand_model.py [--trace .shots/hand-candle/trace] [--layout wide|tall] [--season autumn] [--without term ...]
With --live <folder of hand-live.mjs>, the page itself against the trace: what the lamp adds on the screen, of 255, and the page's share of it.
"""
import argparse, json, re, subprocess
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ROOM_DIR = ROOT / 'src/studies/toji/plate/room'
LUMA = np.array((.2126, .7152, .0722))
SHRINK, SKIP = 2, 2                       # the trace is half the picture's size (hand.py), and every other pixel of that is enough
TERMS = ('box', 'candlestick', 'lattice', 'film', 'mirror')
FLAME_WIDENS = .4                         # of (its half size / its distance)^2, added to a film's alpha^2: a flame is no point (fitted at three places, checked at a fourth and on `tall`)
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


def fresnel(c, ior):
    g = np.sqrt(ior * ior - 1 + c * c); a, b = (g - c) / (g + c), (c * (g + c) - 1) / (c * (g - c) + 1)
    return .5 * a * a * (1 + b * b)


class Model:
    def __init__(self, layout, season):
        self.site = s = site(); self.bare = json.loads((ROOM_DIR / 'bare.json').read_text('utf8'))
        self.all_ids = np.asarray(Image.open(ROOM_DIR / f'bare.plane.{layout}.png')); self.planes = np.array(self.bare['planes'])
        pick = lambda a: a[SHRINK // 2::SHRINK * SKIP, SHRINK // 2::SHRINK * SKIP]
        self.ids = pick(self.all_ids)
        self.albedo = linear(pick(np.asarray(Image.open(ROOM_DIR / f'bare.albedo.{layout}.avif').convert('RGB'))) / 255)
        self.under = linear(pick(np.asarray(Image.open(ROOM_DIR / f'{season}.night.{layout}.avif').convert('RGB'))) / 255)
        self.curve = json.loads((ROOM_DIR / 'box/box.json').read_text('utf8'))['calibration'][season]['night']['curve']
        eye, target, up = np.array(s['eye'], float), np.array(s['target'], float), np.array((0., 1, 0))
        self.view = unit(target - eye); self.right = unit(np.cross(self.view, up)); self.up = np.cross(self.right, self.view)
        self.ref, self.size = s['ref'][layout], np.array(self.all_ids.shape[::-1])
        self.middle = target + self.up * self.ref['y']
        h, w = self.ids.shape; step = SHRINK * SKIP
        c, r = np.meshgrid((np.arange(w) * step + SHRINK // 2 + .5) / self.size[0], (np.arange(h) * step + SHRINK // 2 + .5) / self.size[1])
        self.ray = self.middle + ((c - .5) * self.ref['w'])[..., None] * self.right + ((.5 - r) * self.ref['h'])[..., None] * self.up
        self.n, d = self.planes[self.ids][..., :3], self.planes[self.ids][..., 3]
        self.lit = self.ids > 0
        self.at = self.ray + ((d - dot(self.n, self.ray)) / np.where(self.lit, self.n @ self.view, -1))[..., None] * self.view
        self.color = np.array([int(s['lamp']['color'][i:i + 2], 16) / 255 for i in (1, 3, 5)]) ** 2.2
        self.finish = np.array(self.bare['finish'])[self.ids]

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
        to = lamp - self.at; d2 = dot(to, to); l = to / np.sqrt(d2)[..., None]; nl = np.maximum(dot(self.n, l), 0); nv = np.maximum(self.n @ eye, 1e-3)
        seen = np.ones(self.ids.shape)
        if 'box' in terms: seen *= 1 - np.maximum(*(self.box(lamp, site['box'][k]) for k in ('body', 'lid')))
        if 'candlestick' in terms: seen *= 1 - self.candlestick(lamp)
        if 'lattice' in terms: seen *= ~self.lattice(lamp)
        strikes = falls(d2) * seen                     # irradiance over pi, on a face square to it
        out = self.albedo * (strikes * nl)[..., None]
        half = unit(l + eye); nh, vh = dot(self.n, half), half @ eye
        for i, f in enumerate(self.bare['finishes']):
            if not f or 'film' not in terms: continue
            alpha2, wide = f['alpha'] ** 2, f['alpha'] ** 2 + FLAME_WIDENS * flame ** 2 / d2
            masked = lambda x: 2 * x / (x + np.sqrt(alpha2 + (1 - alpha2) * x * x))
            coat = wide / (np.pi * (nh * nh * (wide - 1) + 1) ** 2) * fresnel(vh, f['ior']) * masked(nv) * masked(np.maximum(nl, 1e-3)) / (4 * nv)
            matte = out
            if 'share' in f:  # a film over wood: under it the wood is darker, and its fibres shine along themselves
                through = (1 - fresnel(nl, f['ior'])) * (1 - fresnel(nv, f['ior'])) / f['ior'] ** 2
                matte = out * ((1 - f['share']) * through)[..., None]
                a, c = f['along'], f['across']
                spread_ = 1 / (np.pi * a * c * ((half[..., 0] / a) ** 2 + (half[..., 2] / c) ** 2 + nh ** 2) ** 2)
                lean = lambda v: (np.sqrt(1 + ((a * v[..., 0]) ** 2 + (c * v[..., 2]) ** 2) / np.maximum(v[..., 1], 1e-3) ** 2) - 1) / 2
                fibres = spread_ / (1 + lean(np.broadcast_to(eye, l.shape)) + lean(l)) / (4 * nv)
                shine = (1 - f['share']) * coat[..., None] + f['share'] * np.minimum(f['gain'] * self.albedo, 1) * fibres[..., None]
            else:
                shine = coat[..., None]
            out = np.where((self.finish == i)[..., None], matte + np.pi * (strikes * (nl > 0))[..., None] * shine, out)
            if 'share' in f and 'mirror' in terms:     # the lit shoji in the desk's film
                leaf = self.bare['shoji']; back = eye * (-1, 1, -1); k = (leaf['z'] - self.at[..., 2]) / back[2]; q = self.at + back * k[..., None]; to_ = lamp - q; e2 = dot(to_, to_)
                blur = np.maximum(f['alpha'] * 2 * k, 1); edge = smooth(-1, 1, (leaf['right'] - q[..., 0]) / blur) * smooth(-1, 1, (q[..., 1] - leaf['foot']) / blur)
                glow = falls(e2) * np.maximum(to_[..., 2], 0) / np.sqrt(e2) * edge * fresnel(eye[1], f['ior']) * (1 - f['share'])
                out = out + np.where((self.finish == i)[..., None], glow[..., None] * leaf['color'], 0)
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
    parser.add_argument('--season', default='autumn')
    parser.add_argument('--without', nargs='*', default=[], choices=TERMS)
    parser.add_argument('--live', type=Path)
    args = parser.parse_args()
    model, terms, rows = Model(args.layout, args.season), [t for t in TERMS if t not in args.without], []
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
