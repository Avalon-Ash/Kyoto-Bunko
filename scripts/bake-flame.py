"""The candle's flame as the page plays it: PERIOD seconds of scripts/flame-sim.py seen by the page's camera, every picture in one file, laid over the
room by night (docs/adr/0059).
    python scripts/flame-sim.py
    python scripts/bake-flame.py [--out DIR]
What lies in the file is the flame alone, with an alpha: over the night's picture (bake-room.py, which has the flame's light in it but not the
flame) it gives what the camera sees. Writes src/studies/toji/plate/room/flame.avif and flame.json: where it lies, and for each picture how much
light the flame gives and where its light comes from, which the box is lit by (room.js candleWaver).
"""
import argparse
import importlib.util
import json
from pathlib import Path

import numpy as np
import warp as wp
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]


def script(name):
    spec = importlib.util.spec_from_file_location(name.replace('-', '_'), ROOT / f'scripts/{name}.py')
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
    return module


BR, SIM = script('bake-room'), script('flame-sim')
CF, MM = SIM.CF, BR.MM
SEASON = 'autumn'                         # whose night it is laid over here; near the candle all four are the candle's own light
COLUMNS = 16
STEP, FINE = .35, 3                       # mm along the line of sight; rays a pixel side
OWN = (1.6, .4, 8.)                       # the flame's own exposure (its brightest, taken for 1), bend and white: see shown()
CHAR = .008                               # what the burnt wick throws back of the flame's brightest: soot, some 2 %, lit from half around
NOTHING = 6e-3                            # an alpha below this
QUALITY = 60


def glow_by_heat(T):
    """The red a unit of soot sends out at temperature T: soot is all of a flame's red, and ROOM.candle.color says the rest."""
    lam = np.linspace(380., 780., 81); m = lam * 1e-9; w = CF.trapz_weights(m)
    bars, kappa = CF.cie1931_xyz(lam), CF.kappa_unit_fv(m)
    xyz = [sum(w[i] * kappa[i] * bar[i] * CF.planck_radiance(float(m[i]), T) for i in range(len(m))) for bar in bars]
    return np.maximum(sum(k * v for k, v in zip(CF.XYZ_TO_REC709[0], xyz)), 0)


@wp.kernel
def look(glow: wp.array3d(dtype=wp.vec2f), at: wp.array2d(dtype=wp.vec3f), stop: wp.array2d(dtype=float), way: wp.vec3f, steps: int, step: float, out: wp.array2d(dtype=float)):
    """at: where each ray starts, in cells; stop: the step at which it meets the wick; way: a step, in cells; glow: what a mm sends out and what of the light behind it is stopped."""
    i, j = wp.tid()
    p, got, through = at[i, j], float(0.), float(1.)
    n = wp.vec3i(glow.shape[0], glow.shape[1], glow.shape[2])
    for s in range(steps):
        if float(s) > stop[i, j]:
            break
        q = p + float(s) * way
        a, b, c = int(wp.floor(q[0])), int(wp.floor(q[1])), int(wp.floor(q[2]))
        if a < 0 or b < 0 or c < 0 or a >= n[0] - 1 or b >= n[1] - 1 or c >= n[2] - 1:
            continue
        f = q - wp.vec3f(float(a), float(b), float(c))
        e = wp.lerp(wp.lerp(wp.lerp(glow[a, b, c], glow[a + 1, b, c], f[0]), wp.lerp(glow[a, b + 1, c], glow[a + 1, b + 1, c], f[0]), f[1]),
                    wp.lerp(wp.lerp(glow[a, b, c + 1], glow[a + 1, b, c + 1], f[0]), wp.lerp(glow[a, b + 1, c + 1], glow[a + 1, b + 1, c + 1], f[0]), f[1]), f[2])
        got += through * e[0] * step
        through *= wp.exp(-e[1] * step)
    out[i, j] = got


def pictures(cell_mm):
    """Every picture's radiance (rows, columns; one channel, bake-room.py's units), the wick's share of each pixel, each picture's light (mean 1), the middle of its light (mm: x, up from the
    wax, z), and the pixels of the wide picture they cover (left, top, width, height)."""
    fields = np.load(ROOT / '.shots/flame/fields.npy', mmap_mode='r').astype(np.float32)
    heat = np.linspace(300, 2300, 512)
    by = glow_by_heat(heat)
    red = np.interp(fields[..., 0], heat, by) * fields[..., 1]
    n = np.array(red.shape[1:]); x, y, z = ((np.arange(m) + .5) * cell_mm - o for m, o in zip(n, (n[0] * cell_mm / 2, 0, n[2] * cell_mm / 2)))
    light = red.sum((1, 2, 3))
    middle = np.stack([(red.sum((2, 3)) * x).sum(1), (red.sum((1, 3)) * y).sum(1), (red.sum((1, 2)) * z).sum(1)], -1) / light[:, None]
    # The candle of the picture burns with a taller flame than the one worked out, which would throb if it were fed that much (flame-sim.py BURNS):
    # it is drawn so much larger that its light comes from where the room's does.
    large = BR.flame()[4] / middle[:, 1].mean()
    kappa = float(CF.kappa_unit_fv(CF.LAM_RGB_M)[0]) * 1e-6 / 1e3  # to a mm, of ppm
    (w, h), ref = BR.pixels('wide'), BR.SITE['ref']['wide']
    c0, r0 = BR.project(BR.ROOM['candle']['at'], 'wide')
    px = MM * ref['w'] / w  # mm
    left, top, wide, high = int(c0 - 17 * large / px), int(r0 - 36 * large / px), int(34 * large / px), int(56 * large / px)
    c, r = np.meshgrid(left + (np.arange(wide * FINE) + .5) / FINE, top + (np.arange(high * FINE) + .5) / FINE)
    O = BR.middle('wide') + ((c / w - .5) * ref['w'])[..., None] * BR.RIGHT + ((.5 - r / h) * ref['h'])[..., None] * BR.UP - BR.ROOM['candle']['at']
    O = (O - (O @ BR.VIEW)[..., None] * BR.VIEW) * MM
    reach = 40 * large
    start = (O - reach * BR.VIEW + (0, BR.flame()[4], 0)) / large / cell_mm + (n[0] / 2 - .5, -.5, n[2] / 2 - .5)
    at, way, steps = wp.array(start.astype(np.float32), dtype=wp.vec3f), wp.vec3f(*[float(v) for v in BR.VIEW * STEP / large / cell_mm]), int(2 * reach / STEP)
    BR.TMP = ROOT / '.shots/flame/tmp'; BR.TMP.mkdir(parents=True, exist_ok=True)
    stand = {}; BR.candlestick(stand)
    met = BR.depth_of(BR.mi.load_dict({'type': 'scene', 'a': stand['shin']}), 'wide', {'crop_offset_x': left, 'crop_offset_y': top, 'crop_width': wide, 'crop_height': high}, FINE)
    wick = np.isfinite(met).mean((1, 3))[..., None]
    along = (met.reshape(high * FINE, wide * FINE) - BR.CAMERA_BACK + (BR.middle('wide') - BR.ROOM['candle']['at']) @ BR.VIEW) * MM  # mm past the middle of the flame
    stop = wp.array(np.minimum((along + reach) / STEP, 1e6).astype(np.float32))
    out, seen = wp.zeros(at.shape), []
    for k in range(len(red)):
        wp.launch(look, at.shape, [wp.array(np.stack([red[k], kappa * fields[k, ..., 1]], -1), dtype=wp.vec2f), at, stop, way, steps, STEP, out])
        seen.append(out.numpy().reshape(high, FINE, wide, FINE).mean((1, 3)))
    seen = np.stack(seen)
    seen *= BR.CANDELA / (seen.sum((1, 2)).mean() * (ref['w'] / w) ** 2)  # on the whole it sends the camera what the room is lit by
    return seen, wick, light / light.mean(), middle * large, (left, top, wide, high)


def shown(seen, wick, under):
    """The flame over the night's picture, encoded -> (colour, alpha). An eye takes in a flame at its own level, though it is a thousand times as
    bright as the wall beside it; one exposure for both leaves a white hole. So, as with the garden by day (bake-room.py adapted()), what is far
    over the room is brought down as a whole, by OWN, and the charred wick with it, which stands dark in it."""
    c = seen[..., None] * np.array(BR.ROOM['candle']['color']) / np.median(seen.max((1, 2)))
    flame, char = BR.tone(c, *OWN), BR.tone(np.array(BR.ROOM['candle']['color']) * CHAR, *OWN)
    want = 1 - (1 - (under * (1 - wick) + char * wick)) * (1 - flame)  # light over light, in encoded colour: a screen
    more = want - under
    alpha = np.maximum(more / np.maximum(1 - under, 1e-3), -more / np.maximum(under, 1e-3)).max(-1, keepdims=True).clip(0, 1)
    alpha = np.where(alpha < NOTHING, 0, alpha)
    return np.clip(under + more / np.maximum(alpha, NOTHING), 0, 1), alpha


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--out', type=Path, default=ROOT / 'src/studies/toji/plate/room')
    args = parser.parse_args()
    facts = json.loads((ROOT / '.shots/flame/facts.json').read_text('utf8'))
    seen, wick, light, middle, (left, top, wide, high) = pictures(facts['cell_mm'])
    under = BR.shown_as(SEASON, 'night', 'wide', check_script=False)[0][top:top + high, left:left + wide]
    colour, alpha = shown(seen, wick, under)
    rows, columns = (np.nonzero(alpha.max((0, 3)).max(k) > 0)[0] for k in (1, 0))
    r0, r1, c0, c1 = max(rows[0] - 1, 0), rows[-1] + 2, max(columns[0] - 1, 0), columns[-1] + 2
    colour, alpha, left, top = colour[:, r0:r1, c0:c1], alpha[:, r0:r1, c0:c1], left + c0, top + r0
    n, high, wide = colour.shape[:3]; down = -(-n // COLUMNS)
    sheet = np.zeros((down * high, COLUMNS * wide, 4), np.uint8)
    for k in range(n):
        y, x = k // COLUMNS * high, k % COLUMNS * wide
        sheet[y:y + high, x:x + wide] = np.concatenate([colour[k], alpha[k]], -1) * 255 + .5
    (w, h), ref, sway = BR.pixels('wide'), BR.SITE['ref']['wide'], middle - middle.mean(0)
    args.out.mkdir(parents=True, exist_ok=True)
    BR.replace(args.out / 'flame.avif', lambda to: Image.fromarray(sheet).save(to, 'AVIF', quality=QUALITY, speed=4))
    said = {
        'period': facts['period'] * 1000, 'pictures': n, 'columns': COLUMNS, 'rows': down,
        # in the picture plane of static-layout.js, plate units: the middle of a picture (y up) and its size
        'at': {'x': round(float((left + wide / 2) / w - .5) * ref['w'], 2), 'y': round(ref['y'] + float(.5 - (top + high / 2) / h) * ref['h'], 2), 'w': round(wide / w * ref['w'], 2), 'h': round(high / h * ref['h'], 2)},
        'still': int(np.abs(np.c_[sway / sway.std(0), (light - 1) / light.std()]).max(1).argmin()),  # the picture nearest the mean of all: for a page that may not move
        'sway': [[round(float(v), 2) for v in row] for row in sway / MM],  # where the light comes from, off its mean place: x, y, z, plate units
    }
    BR.replace(args.out / 'flame.json', lambda to: to.write((json.dumps(said) + '\n').encode()))
    print('light', light.min().round(3), light.max().round(3), light.std().round(4), 'sway mm', sway.std(0).round(2), np.abs(sway).max().round(2), 'sheet', sheet.shape, (args.out / 'flame.avif').stat().st_size, {k: v for k, v in said.items() if k != 'sway'})


if __name__ == '__main__':
    main()
