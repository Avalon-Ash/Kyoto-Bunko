"""The room behind the box, path traced ahead of time (docs/adr/0053, docs/plans/2026-12-25-shoin-room.md): a tsuke-shoin's desk, the low
window of little shoji with two leaves slid away, and a small garden in snow with a yukimi lantern.
    python scripts/bake-room.py <season> [day,night,moon] [--spp N] [--retone] [--resume] [--out DIR]
Needs Mitsuba 3 (CUDA, an NVIDIA GPU), numpy, pillow and node. On an RTX 4070 all six pictures take about five minutes at the default
512 samples. Mitsuba now and then dies of a CUDA illegal memory access: run it again, with --resume to keep what was traced.

The box and its shadow are not in the picture: the page draws them live over it (ADR 0051). The room is one scene of the site's own sizes,
traced by the site's lights. The garden is a model of itself, small so that it shows through an orthographic window, so the room's lamps and
window light would reach it at the wrong distances: it is traced again alone under its own sky, sun or moon and lantern. In the room's pass
the garden is black, so that pass is the room's share of each pixel and no more, and the two are added once, by one mask.

Bake again when the site's numbers the pictures are made of change (scripts/room-places.mjs gathers them and their digest, which this
writes beside the pictures in manifest.json; scripts/room-pictures.test.mjs fails when they differ). What is only the room's is named
below, what a season changes is in SEASONS; the stones, lantern and candlestick are scripts/room/*.obj.
Writes src/studies/toji/plate/room/<season>.<day|night|moon>.<wide|tall>.avif and manifest.json, and to .shots/shoin/bake/ the linear
light of each (npy), measures.json, <season>-sheet.png and crops. --retone rewrites the pictures from the npy without tracing. night has
the candle burning; moon is the same without flame or its light (the page cross-fades the two), so it takes night's exposure and garden,
and asking for night bakes both.
"""
import argparse, hashlib, importlib.util, json, math, os, subprocess, sys, time
from pathlib import Path

sys.dont_write_bytecode = True
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location('bake_light', ROOT / 'scripts/bake-light.py')  # its helpers only; also picks the CUDA variant
BL = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(BL)
import mitsuba as mi

SITE = json.loads(subprocess.run(['node', str(ROOT / 'scripts/room-places.mjs')], capture_output=True, text=True, encoding='utf8', check=True).stdout)
ROOM, SHOIN, PAPER_Y = SITE['room'], SITE['shoin'], SITE['paperY']
OUT = ROOT / 'src/studies/toji/plate/room'
WORK = ROOT / '.shots/shoin/bake'
TMP = WORK / 'tmp'
LIGHTS, LAYOUTS = ('day', 'night', 'moon'), ('wide', 'tall')

# ---- sizes (real millimetres; sources in .shots/shoin/ref/dimensions.md)
MM = SITE['lidMm'] / SITE['lidWidth']     # millimetres a plate unit
mm = lambda v: np.asarray(v, float) / MM  # real millimetres to plate units: things indoors
GARDEN_SCALE = .071                       # the camera has no perspective: the garden is built as a model of itself, small enough that
gmm = lambda v: mm(v) * GARDEN_SCALE     # a whole lantern and the lower half of the fence show through the open window; real millimetres of the garden to plate units

WINDOW_Z = SHOIN['window']['z']
DESK_Y = PAPER_Y - float(mm(.6))         # the sheet lies on the desk, and is this thick
SILL_Y = PAPER_Y + SHOIN['window']['sill']  # over the desk as the page reckons it (backdrop.js openingOnStage): the paper's plane
DESK_HALF = float(mm(1400))              # half the board, and how far it comes toward the viewer
GARDEN_Y = DESK_Y - float(gmm(640))      # the garden's ground

# The shoin's little shoji, four leaves sliding in two tracks on a low sill; sizes rough (no source). Post and head: the same.
LEAF = (SHOIN['window']['open'][1] - SHOIN['window']['open'][0]) / 2 * MM  # mm: two leaves are slid away
LEAF_SHY, LEAF_THICK = 2., .92           # mm the front track stands back from the sill's edge; a leaf's thickness in its track
LEAF_DEEP = (SHOIN['window']['deep'] * MM - LEAF_SHY) / (1 + LEAF_THICK)  # mm a track: both fit on the sill, so no light slips under a leaf
STILE, RAIL, KUMIKO, KUMIKO_ACROSS, KUMIKO_UP = 24., 36., 6., 4, 150.  # across: cells a leaf; up: a cell's height
HEAD, HEAD_HIGH, POST = 1000., 40., 105.  # the head beam's underside over the desk, its height; the post beside the opening

# ---- light (what a season changes is in SEASONS)
CANDELA = 1.0e6                           # plate units: irradiance at d is CANDELA / d², in the brightest channel
NIGHT_GARDEN = 4                          # times the samples for the garden by night: its small lamp is the last thing to come clean

# ---- the air in the garden: what is farther is softer and takes on the colour of the lit air; screen px of a 1440x900 desktop are about plate units
SOFT_NEAR, SOFT_FAR = .3, .6              # sigma at the window and at the fence
SOFT_WOOD = 4.5                           # sigma of the wood behind the fence
HAZE_NEAR, HAZE_FAR, HAZE_WOOD = .04, .08, .25  # share of the air's own light there
AIR_LIGHT = .55                           # how bright the lit air is against all that sky and sun could give it

# ---- picture
SHOULDER = .42                            # the curve is x / (1 + SHOULDER x) up to its bend
DAY_BEND, DAY_WHITE = 1.4, 6.             # exposed light where the day's curve leaves that for its logarithm (over the sheet's own), and where it reaches white
NIGHT_BEND = 135 / 255                    # by night it bends from this display value, and reaches white at the flame itself
PAPER_ALBEDO = .85                        # the sheet throws back this much of its colour as the page shows it (exposure makes up the rest)
AVIF_QUALITY = 70
FIREFLY = 2.                              # a pass may be this many times the passes' median at a pixel: rare paths come out as bright specks
MASK_SAMPLES = 3                          # rays a pixel side for the garden's share of it
MOON_SCALE = .5                           # moon is saved at this share of the pixels: it is only cross-faded under night
CAMERA_BACK, CAMERA_FAR = 4000., 14000.
DEPTH = 9

# ---- camera: the site's, orthographic; each frame's middle is ref.y (view.js HOME_RISE) up the picture from TARGET
EYE, TARGET = np.array(SITE['eye'], float), np.array(SITE['target'], float)
VIEW = (TARGET - EYE) / np.linalg.norm(TARGET - EYE)
RIGHT = np.cross(VIEW, [0, 1, 0]); RIGHT /= np.linalg.norm(RIGHT)
UP = np.cross(RIGHT, VIEW)


def middle(layout):
    return TARGET + UP * SITE['ref'][layout]['y']


def pixels(layout):
    ref = SITE['ref'][layout]
    return int(ref['w'] * ref['texel'] + .5), int(ref['h'] * ref['texel'] + .5)  # JavaScript's Math.round, as the test has it


def project(point, layout):
    """Column and row, in pixels, where the picture shows a point."""
    (w, h), ref, d = pixels(layout), SITE['ref'][layout], np.asarray(point, float) - middle(layout)
    return (d @ RIGHT / ref['w'] + .5) * w, (.5 - d @ UP / ref['h']) * h


def camera(layout):
    (w, h), ref = pixels(layout), SITE['ref'][layout]
    # Mitsuba's orthographic film spans ±1 across and ±h/w up: scale each so the frame is exactly ref's.
    to_world = mi.ScalarTransform4f().look_at(origin=list(map(float, middle(layout) - VIEW * CAMERA_BACK)), target=list(map(float, middle(layout))), up=[0, 1, 0]).scale([ref['w'] / 2, ref['h'] / 2 * w / h, 1])
    return mi.load_dict({'type': 'orthographic', 'near_clip': 1., 'far_clip': CAMERA_FAR, 'to_world': to_world, 'film': {'type': 'hdrfilm', 'width': w, 'height': h, 'rfilter': {'type': 'box'}}})  # box: a pixel is its area, as the mask counts it


def check_camera(layout):
    """The camera and project() agree: the ray through a point's pixel passes through the point."""
    cam, (w, h) = camera(layout), pixels(layout)
    for p in ([*SHOIN['sheet']['at']], ROOM['candle']['at']):
        p = np.array(p if len(p) == 3 else [p[0], PAPER_Y, p[1]], float)
        c, r = project(p, layout)
        ray, _ = cam.sample_ray(0, 0, mi.Point2f(float(c / w), float(r / h)), mi.Point2f(0, 0))
        o, d = np.array(ray.o).ravel(), np.array(ray.d).ravel()
        assert np.linalg.norm(np.cross(p - o, d)) < 1, (layout, p, 'camera and project() disagree')


# ---- meshes
rgb = lambda c: {'type': 'rgb', 'value': [float(v) for v in c]}
two = lambda b: {'type': 'twosided', 'b': b}
picture = lambda a, wrap='clamp': {'type': 'bitmap', 'bitmap': mi.Bitmap(np.clip(a, 0, .98).astype(np.float32)), 'raw': True, 'wrap_mode': wrap}
principled = lambda color, **k: two({'type': 'principled', 'base_color': rgb(color), **k})
diffuse = lambda color: two({'type': 'diffuse', 'reflectance': rgb(color)})
thin = lambda color, through: {'type': 'principledthin', 'base_color': rgb(color), 'roughness': .9, 'diff_trans': through, 'spec_trans': 0., 'eta': 1.3}


REACH = {}  # where on the picture's plane each mesh reaches: u from, u to, v from, v to (plate units from TARGET)


def add(parts, name, V, F, look, uv=None, smooth=False):
    path = TMP / f'{name}.ply'
    TMP.mkdir(parents=True, exist_ok=True)
    q = np.asarray(V, float) - TARGET
    u, v = q @ RIGHT, q @ UP
    REACH[name] = (u.min(), u.max(), v.min(), v.max())
    BL.write_ply(path, np.asarray(V, float), np.asarray(F), uv)
    parts[name] = {'type': 'ply', 'filename': str(path), 'face_normals': not smooth, 'b': look}


def boxes(parts, name, items, look):
    """items: (x0, y0, z0, x1, y1, z1)."""
    V, F = [], []
    for x0, y0, z0, x1, y1, z1 in items:
        n = len(V)
        V += [[x, y, z] for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
        F += [[n + a for a in f] for f in ((0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3))]
    add(parts, name, V, F, look)


def noise(x, z, seed, octaves=4):
    r, total, amp = np.random.default_rng(seed), 0, 1.
    for o in range(octaves):
        g = r.random((64, 64)); u, v = (x * 2 ** o) % 64, (z * 2 ** o) % 64
        i, j = u.astype(int), v.astype(int); f, k = u - i, v - j; f, k = f * f * (3 - 2 * f), k * k * (3 - 2 * k)
        total = total + amp * ((g[i, j] * (1 - f) + g[(i + 1) % 64, j] * f) * (1 - k) + (g[i, (j + 1) % 64] * (1 - f) + g[(i + 1) % 64, (j + 1) % 64] * f) * k)
        amp *= .5
    return total / (2 - 2 ** (1 - octaves))


def surface(parts, name, x, z, y, look, uv=None):
    """A grid of points as one smooth mesh."""
    n, m = x.shape; i = np.arange(n * m).reshape(n, m)
    a, b, c, d = i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel()
    add(parts, name, np.stack([x, y, z], -1).reshape(-1, 3), np.concatenate([np.stack([a, d, c], 1), np.stack([a, c, b], 1)]), look, uv, True)


def noise_map(n, seed, scale):
    u, v = np.meshgrid(np.arange(n) / n, np.arange(n) / n)
    return noise(u * scale, v * scale, seed, 4)


def speckled(color, seed, contrast=.7, **k):
    """Stone: a colour with grains in it."""
    a = np.array(color) * (1 + contrast * (noise_map(256, seed, 40) - .5) + contrast * (noise_map(256, seed + 1, 6) - .5))[..., None]
    return two({'type': 'principled', 'base_color': picture(a, 'repeat'), 'roughness': .85, 'specular': .2, **k})


MODEL = {name: ROOT / f'scripts/room/{name}.obj' for name in SITE['models']}  # what is here is in the digest


def load_obj(path):
    """{object name: (vertices as the file has them, faces from 0)}: Mitsuba's obj plugin would merge the objects."""
    V, parts, name = [], {}, None
    for line in path.read_text('utf8').splitlines():
        t = line.split()
        if not t:
            continue
        if t[0] == 'o':
            name = t[1]
        elif t[0] == 'v':
            V.append([float(v) for v in t[1:4]])
        elif t[0] == 'f':
            i = [int(v.split('/')[0]) - 1 for v in t[1:]]
            parts.setdefault(name, []).extend([i[0], i[k], i[k + 1]] for k in range(1, len(i) - 1))
    out = {}
    for name, F in parts.items():
        used, back = np.unique(np.array(F), return_inverse=True)
        out[name] = (np.array(V)[used], back.reshape(-1, 3))
    return out


def stand(V, at, size, turn=0.):
    """A model in mm, z up, its foot at z = 0, stood at `at`; size: plate units a mm; turn: degrees."""
    c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn))
    x, y, z = V[:, 0], V[:, 2], -V[:, 1]
    return np.stack([x * c + z * s, y, z * c - x * s], -1) * size + np.asarray(at, float)


def blur(a, sigma):
    """Gaussian, along both axes of a 2D array."""
    r = int(np.ceil(2.5 * sigma))
    k = np.exp(-.5 * (np.arange(-r, r + 1) / max(sigma, 1e-3)) ** 2); k /= k.sum()
    for axis in (0, 1):
        pad = [(r, r) if i == axis else (0, 0) for i in range(a.ndim)]
        b = np.pad(a, pad, 'edge')
        a = sum(w * np.take(b, np.arange(i, i + a.shape[axis]), axis) for i, w in enumerate(k))
    return a


def snow_on(parts, name, V, F, thick, look, up=.35, over=0.):
    """Snow lying on whatever faces the sky in a mesh: found by casting down on a grid, `thick` deep, rounded at its edge.
    over: nothing lower than this share of the mesh's height holds any."""
    add(one := {}, name + '-under', V, F, look)
    scene = mi.load_dict({'type': 'scene', **one})
    cell = thick / 10
    lo, hi = V.min(0) - thick, V.max(0) + thick
    x, z = np.meshgrid(np.arange(lo[0], hi[0], cell), np.arange(lo[2], hi[2], cell))
    O = np.stack([x, np.full_like(x, hi[1] + 10), z], -1).reshape(-1, 3).astype(np.float32)
    si = scene.ray_intersect(mi.Ray3f(mi.Point3f(*O.T), mi.Vector3f(0, -1, 0)))
    H, ny, hit = (np.array(a).reshape(x.shape) for a in (si.p.y, si.n.y, si.is_valid()))
    holds = hit & (np.abs(ny) > up) & (H > V[:, 1].min() + over * np.ptp(V[:, 1]))
    if not holds.any():
        return
    def grown(a, steps, pick=np.max):
        for _ in range(steps):
            a = pick([a] + [np.roll(a, d, k) for d in (-1, 1) for k in (0, 1)], 0)
        return a
    holds = grown(grown(holds, 5), 5, np.min) & hit  # holes closed
    m = blur(holds.astype(float), 3.5)
    filled = np.where(holds, H, -np.inf)
    for _ in range(24):  # the rim takes the height of the edge it hangs from
        near = np.max([np.roll(filled, d, a) for d in (-1, 1) for a in (0, 1)], 0)
        filled = np.where(np.isfinite(filled), filled, near)
    filled = grown(np.where(np.isfinite(filled), filled, V[:, 1].min()), 2)  # over the grain of what it lies on
    deep = thick * BL.smooth(.1, .8, m) * (.9 + .2 * noise(x / thick / 2 + 7, z / thick / 2 + 3, 41))
    # past its edge the skin dives under the surface, so what is seen ends in a smooth line and a lip that hangs a little
    y = blur(filled, 3.) + deep - .45 * thick * (1 - BL.smooth(.08, .42, m))
    n, k = x.shape
    i = np.arange(n * k).reshape(n, k)
    on = m > .03
    q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1)[on[:-1, :-1] & on[1:, :-1] & on[1:, 1:] & on[:-1, 1:]]
    used, back = np.unique(np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), return_inverse=True)
    add(parts, name, np.stack([x, y, z], -1).reshape(-1, 3)[used], back.reshape(-1, 3), look, None, True)


# ---- indoors: the desk, the sheet, the window, the candlestick
def wood_map(w, h, wide, long, seed):
    """SHOIN.desk with a fine straight grain along x, lines 3 to 8 mm apart; wide, long: the board's size in mm (x, z)."""
    x, z = np.meshgrid(np.arange(w) / w * wide, np.arange(h) / h * long)
    z = z + 6 * (noise(x / 500, z / 400, seed, 3) - .5)
    k = 1 + .5 * (noise(z / 5.5, x / 2500, seed + 1, 2) - .5) + .2 * (noise(z / 60, x / 900, seed + 2, 3) - .5)
    return k[..., None] / k.mean() * SHOIN['desk']


def desk(parts):
    x, z = np.meshgrid([-DESK_HALF, DESK_HALF], [WINDOW_Z, DESK_HALF], indexing='ij')
    board = wood_map(1400, 4096, 2 * DESK_HALF * MM, (DESK_HALF - WINDOW_Z) * MM, 5)
    look = two({'type': 'principled', 'base_color': picture(board), 'roughness': .3, 'specular': .4, 'clearcoat': .4, 'clearcoat_gloss': .9})
    add(parts, 'desk', np.stack([x, np.full_like(x, DESK_Y), z], -1).reshape(-1, 3), [[0, 1, 3], [0, 3, 2]], look, np.array([[0, 0], [0, 1], [1, 0], [1, 1]], float))


def sheet_of_paper(parts, time_of):
    """The page's sheet (colour and fibre tile as backdrop.js lays them), torn at the edges and lifting a little."""
    tile = paper_tile()
    albedo = unsrgb(paper_srgb(time_of, tile)) * PAPER_ALBEDO
    (cx, cz), (hw, hh) = SHOIN['sheet']['at'], SHOIN['sheet']['half']
    a, b = np.meshgrid(np.linspace(-1, 1, 420), np.linspace(-1, 1, 360), indexing='ij')
    px, pz = cx + a * hw, cz + b * hh
    ragged, grain = float(mm(6)), float(mm(18))
    ex = (noise(pz / grain + 40, np.sign(a) * 3 + 8, 11, 3) - .5) * ragged * np.abs(a) ** 10
    ez = (noise(px / grain + 7, np.sign(b) * 5 + 20, 12, 3) - .5) * ragged * np.abs(b) ** 10
    lift = (np.clip(np.maximum(np.abs(a), np.abs(b)) - .93, 0, 1) / .07) ** 2 * float(mm(1)) * noise(px / mm(86) + 3, pz / mm(86) + 5, 13)
    wide = SHOIN['sheet']['fibre']  # one fibre tile, as the page's lamp reads it (ground-shadow.js)
    uv = np.stack([px / wide, pz / (wide * tile.shape[0] / tile.shape[1])], -1).reshape(-1, 2)
    surface(parts, 'paper', px + ex, pz + ez, PAPER_Y + lift, two({'type': 'diffuse', 'reflectance': picture(albedo, 'repeat')}), uv)


def window(parts):
    """A tsuke-shoin's window: a low sill on the board, four small shoji of which the right two are slid behind the left two, so
    SHOIN.window.open is nothing but air; the post right of it, the head beam and the small wall over it."""
    wood = principled((.13, .075, .04), roughness=.45, specular=.35)
    washi = thin((.86, .83, .76), .9)
    left, right = SHOIN['window']['open']
    half = DESK_HALF
    boxes(parts, 'sill', [(-half, DESK_Y - float(mm(20)), WINDOW_Z - SHOIN['window']['deep'], half, SILL_Y, WINDOW_Z)], wood)
    leaf, stile, rail, bar, up, deep, post = (float(mm(v)) for v in (LEAF, STILE, RAIL, KUMIKO, KUMIKO_UP, LEAF_DEEP, POST))
    head, head_high = DESK_Y + float(mm(HEAD)), float(mm(HEAD_HIGH))

    def quad(name, x0, x1, y0, y1, z, look):
        add(parts, name, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [[0, 1, 2], [0, 2, 3]], look)

    def shoji(name, x0, track):
        x1, front = x0 + leaf, WINDOW_Z - float(mm(LEAF_SHY)) - track * deep
        back, foot = front - deep * LEAF_THICK, SILL_Y + rail
        frame = [(x0, SILL_Y, back, x0 + stile, head, front), (x1 - stile, SILL_Y, back, x1, head, front),
                 (x0, SILL_Y, back, x1, foot, front), (x0, head - stile, back, x1, head, front)]
        inner = ((front + back) / 2, (front + back) / 2 + bar)
        frame += [(x - bar / 2, foot, inner[0], x + bar / 2, head, inner[1]) for x in x0 + stile + (leaf - 2 * stile) * np.arange(1, KUMIKO_ACROSS) / KUMIKO_ACROSS]
        frame += [(x0, y, inner[0], x1, y + bar, inner[1]) for y in np.arange(foot + up, head - stile, up)]
        boxes(parts, name + '-frame', frame, wood)
        quad(name + '-paper', x0, x1, foot, head, inner[0], washi)

    for i in range(2):
        x0 = left - (2 - i) * leaf
        shoji(f'shoji-closed{i}', x0, i % 2)
        shoji(f'shoji-slid{i}', x0 - float(mm(14)), 1 - i % 2)  # its edge shows behind the one it hides behind
    boxes(parts, 'post', [(right, DESK_Y - float(mm(20)), WINDOW_Z - post, right + post, head, WINDOW_Z)], wood)
    boxes(parts, 'head', [(-half, head, WINDOW_Z - float(mm(60)), half, head + head_high, WINDOW_Z)], wood)
    quad('wall', -half, half, head + head_high, head + float(mm(900)), WINDOW_Z - float(mm(20)), diffuse((.34, .27, .17)))


def candlestick(parts):
    """scripts/room/shokudai.obj, standing on the desk under ROOM.candle.at."""
    x, _, z = ROOM['candle']['at']
    looks = {'dai': principled((.035, .03, .027), metallic=.8, roughness=.42), 'rosoku': diffuse((.75, .68, .52)), 'shin': diffuse((.02, .015, .01))}
    for name, (V, F) in load_obj(MODEL['shokudai']).items():
        add(parts, name, stand(V, (x, PAPER_Y, z), float(mm(1)) * candle_scale()), F, looks[name])


FOOT_RIM = SITE['footRimMm']  # the candlestick's foot is widest within this of the desk (it is chamfered underneath)


def candle_scale():
    """The model (mm, z up) is scaled until its foot is SHOIN.stand wide: the page leaves that circle of the sheet to it (scripts/room.test.mjs)."""
    foot = load_obj(MODEL['shokudai'])['dai'][0]
    return SHOIN['stand'] / float(mm(np.hypot(foot[foot[:, 2] < FOOT_RIM, 0], foot[foot[:, 2] < FOOT_RIM, 1]).max()))


def flame_size():
    """Half height: from the wax's top to ROOM.candle.at. Half width: ROOM.candle.flame is the half size the site casts its shadows with, their geometric mean."""
    wax_top = load_obj(MODEL['shokudai'])['rosoku'][0][:, 2].max() * candle_scale()
    hh = ROOM['candle']['at'][1] - PAPER_Y - float(mm(wax_top))
    assert hh > 0, 'the flame of ROOM.candle.at is under the wax of shokudai.obj at SHOIN.stand'
    return ROOM['candle']['flame'] ** 2 / hh, hh


FLAME_BELLY, FLAME_DRAW, FLAME_SLIM = .7, 1.5, .8  # a flame is a drop: widest this far down from its tip, drawn to a point above (the power), and slimmer than the ellipse of its half sizes


def flame_mesh():
    """The drop, round ROOM.candle.at."""
    hw, hh = flame_size()
    n, m = 24, 16
    t, p = np.meshgrid(np.linspace(0, np.pi, m + 1), np.arange(n) / n * 2 * np.pi, indexing='ij')
    up = (1 - np.cos(t)) / 2  # 0 at the tip, 1 at the foot
    wide = np.where(up > FLAME_BELLY, np.sqrt(np.clip(1 - ((up - FLAME_BELLY) / (1 - FLAME_BELLY)) ** 2, 0, 1)), (up / FLAME_BELLY) ** FLAME_DRAW) * hw * FLAME_SLIM
    V = np.stack([wide * np.cos(p), np.cos(t) * hh, wide * np.sin(p)], -1).reshape(-1, 3)
    q = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m) for j in range(n)]
    return V + ROOM['candle']['at'], np.array([f for a, b, c, d in q for f in ((a, b, c), (a, c, d))])


def to_candle():
    """From the middle of the sheet to the flame."""
    cx, cz = SHOIN['sheet']['at']
    return np.array(ROOM['candle']['at'], float) - [cx, PAPER_Y, cz]


def flame_radiance():
    """The brightest channel of the flame's light (ROOM.candle.color's brightest is 1): what, over the area the drop shows the middle of the
    sheet, gives CANDELA."""
    V, F = flame_mesh()
    faces = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]) / 2  # area along each normal
    toward = -to_candle() / np.linalg.norm(to_candle())
    return CANDELA / (np.abs(faces @ toward).sum() / 2)  # a closed drop shows half of its faces


def candle_on_sheet():
    """The luminance of the candle's irradiance at the middle of the sheet: what the eye at night is adapted to."""
    away = to_candle()
    return CANDELA * away[1] / np.linalg.norm(away) ** 3 * (LUMA @ ROOM['candle']['color'])


def flame_light():
    V, F = flame_mesh()
    TMP.mkdir(parents=True, exist_ok=True)
    BL.write_ply(TMP / 'flame.ply', V, F)
    radiance = np.array(ROOM['candle']['color']) * flame_radiance()
    return {'type': 'ply', 'filename': str(TMP / 'flame.ply'), 'emitter': {'type': 'area', 'radiance': rgb(radiance)}}


# ---- the garden, by season. Its own frame: real millimetres, x along the window, y over the garden's ground, z out from the window (negative).
def place(x, y, z):
    return np.stack(np.broadcast_arrays(gmm(x), GARDEN_Y + gmm(y), WINDOW_Z + gmm(z)), -1)


# x, z of each thing's foot in the garden's real mm, composed for the desktop's home view (checked below)
LANTERN = (-540, -2290)
LANTERN_TURN = 12.
# x, z; width, depth, height; seed. A sanzon group left of the lantern (main, its two companions) and two low stones to its right.
# The stones of scripts/room/stones.obj: name, x, z, size (of the model), turn (degrees, a split face toward the camera). A sanzon group
# left of the lantern (shu, its two companions) and a low one (fuse) to its right.
ROCKS = [('shu', -1330, -2240, 1.15, 20.), ('fuku_a', -1180, -2880, 1.0, -35.), ('fuku_b', -1760, -2520, 1.0, 60.), ('fuse', 210, -2200, 1.15, 10.)]
SUNK = 30.      # mm of each stone under the snow
CREASE = 25.    # degrees: an edge sharper than this stays sharp
# clipped round shrubs: x, z, width, height
SHRUBS = [(2350, -2900, 1250, 520), (4500, -3100, 1400, 580)]  # two low ones, at the picture's edge
FENCE_Z = -3890
FENCE_HIGH = 1360           # the canes; the cap and what lies on it sit on their tops
WOOD_BEHIND = 1500          # how far beyond the fence the wood begins
GARDEN_ENDS = (-14000, 16000)  # ground and fence along the window: past what the widest stage shows
def sill_v(u):
    """How high on the picture the sill's far edge lies at u."""
    y, z = SILL_Y, WINDOW_Z - SHOIN['window']['deep']
    x = TARGET[0] + (u - np.array((0, y - TARGET[1], z - TARGET[2])) @ RIGHT) / RIGHT[0]
    return np.array((x - TARGET[0], y - TARGET[1], z - TARGET[2])) @ UP


def composed(parts):
    """The lantern stands at 62-72% of a 1440x900 desktop's width, the whole of it in the home view and clear of the sill."""
    view = SITE['desktop']
    r = np.array([REACH[n] for n in parts if n.startswith(('ashi', 'chudai', 'hibukuro', 'kasa', 'hoju')) and not n.endswith('-under')])
    u0, u1, v0, v1 = r[:, 0].min(), r[:, 1].max(), r[:, 2].min(), r[:, 3].max()
    at = ((u0 + u1) / 2 - view['left']) / (view['right'] - view['left'])
    print('lantern at', round(float(at), 3), 'of a desktop, over the sill', round(float(v0 - sill_v(u0))), 'under the top', round(float(view['top'] - v1)), '(plate units)')
    assert .62 <= at <= .72 and v0 > sill_v(u0) and u1 < view['right'] and v1 < view['top'], 'the lantern is out of place'


def edge_split(V, F, crease):
    """Vertices parted along every edge sharper than `crease`, so smooth normals keep those edges (the obj carries no normals)."""
    N = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N /= np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]
    root = np.arange(F.size)  # one node a face's corner

    def find(i):
        while root[i] != i:
            root[i] = root[root[i]]; i = root[i]
        return i

    edges = {}
    for f, face in enumerate(F):
        for k in range(3):
            a, b = 3 * f + k, 3 * f + (k + 1) % 3
            u, v = face[k], face[(k + 1) % 3]
            other = edges.pop((min(u, v), max(u, v)), None)
            if other is None:
                edges[(min(u, v), max(u, v))] = (f, {u: a, v: b})
            elif N[f] @ N[other[0]] > np.cos(np.radians(crease)):
                for vertex, corner in ((u, a), (v, b)):
                    root[find(corner)] = find(other[1][vertex])
    used, back = np.unique([find(i) for i in range(F.size)], return_inverse=True)
    return V[F.ravel()[used]], back.reshape(-1, 3), len(edges)


def rock(parts, i, name, x, z, size, turn, snow):
    """A stone of the model, moved to its own middle and stood in the snow; returns its footprint's width and depth."""
    V, F = load_obj(MODEL['stones'])[name]
    V = (V - [*(V[:, :2].min(0) + V[:, :2].max(0)) / 2, 0]) * size
    P = stand(V, (0, -SUNK, 0), 1., turn)  # real mm, y up
    wide, deep, high = np.ptp(P[:, 0]), np.ptp(P[:, 2]), P[:, 1].max()
    W = gmm(P) + place(x, 0, z)
    Q, G, open_edges = edge_split(W, F, CREASE)
    assert not open_edges, f'{name} is not closed'
    q = edge_split(P, F, CREASE)[0]
    uv = np.stack([(q[:, 0] + .7 * q[:, 2]) / 1700, (q[:, 1] + .45 * q[:, 2]) / 1700], -1)
    add(parts, f'rock{i}', Q, G, speckled((.016, .02, .021), 3 + 5 * i, 1.7, roughness=.6, specular=.3), uv, True)
    if snow:
        snow_on(parts, f'rock{i}-snow', W, F, float(gmm(min(80, .2 * high))), snow, up=.45, over=.62)
    return wide, deep


def shrub(parts, name, x, z, wide, high, seed, leaf, snow=None):
    """A clipped bush: a lumpy dome, snow on what of it faces the sky."""
    R = np.random.default_rng(seed)
    t, p = np.meshgrid(np.linspace(0, .62, 40) * np.pi, np.arange(72) / 72 * 2 * np.pi, indexing='ij')
    D = np.stack([np.sin(t) * np.cos(p), np.cos(t), np.sin(t) * np.sin(p)], -1)
    around = lambda k, s: noise(D[..., 0] * k + D[..., 1] * k * .7 + 9, D[..., 2] * k - D[..., 1] * k * .6 + 4, s, 3) - .5
    swell = 1 + .14 * around(1.6, seed)
    size = np.array((wide / 2, high, wide / 2 * R.uniform(.75, 1.)))
    at = np.array((x, 0, z), float)
    n, m = t.shape
    idx = np.arange(n * m).reshape(n, m)

    def mesh(tag, r, look):
        a, b, c, d = idx[:-1], idx[1:], np.roll(idx[1:], -1, 1), np.roll(idx[:-1], -1, 1)
        F = np.concatenate([np.stack([a, c, b], -1).reshape(-1, 3), np.stack([a, d, c], -1).reshape(-1, 3)])
        P = (D * r[..., None] * size + at).reshape(-1, 3)
        add(parts, name + tag, place(P[:, 0], P[:, 1], P[:, 2]), F, look, None, True)

    mesh('', swell * (1 + .05 * around(14, seed + 1)), leaf)
    if not snow:
        return
    lie = BL.smooth(.3, .62, D[..., 1] + .2 * around(2.5, seed + 2))
    mesh('-snow', swell * (.95 + .17 * lie), snow)


def wood_behind(parts, layers):
    """Behind the fence: one mass of trees rising away (air() throws it out of focus). layers: (name, how far over the mass, look); the
    first is the mass itself, the rest lie in soft patches on it (the height given is a function of the patch, 0 to 1)."""
    near = FENCE_Z - WOOD_BEHIND
    x, z = np.meshgrid(np.linspace(*GARDEN_ENDS, 600), np.linspace(near, -24000, 420), indexing='ij')
    y = np.clip((near - z) / 700, 0, 1) * (1200 - .22 * (z - near)) + 1500 * (noise(x / 1700, z / 1700, 71, 3) - .5) + 350 * (noise(x / 450, z / 450, 72, 2) - .5)
    patch = BL.smooth(.4, .8, noise(x / 600 + 3, z / 450 + 8, 73, 4))
    for name, lift, look in layers:
        P = place(x, y + lift(patch), z)
        surface(parts, name, P[..., 0], P[..., 2], P[..., 1], look)


def ground_height(x, z, feet):
    """Long soft swells, a hollow and a drift round every foot; x, z and the height in the garden's real mm."""
    y = 100 * (noise(x / 800 + 5, z / 800 + 3, 21, 3) - .5) + 10 * (noise(x / 140, z / 140, 22) - .5)
    for sx, sz, wide, deep in feet:
        d = np.hypot((x - sx) / (wide / 2), (z - sz) / (deep / 2))
        y = y + 85 * np.exp(-((d - 1.2) / .42) ** 2) - 12 * np.exp(-((d - .8) / .2) ** 2)
    return y


def ground(parts, feet, look, uv_tile=None):
    """uv_tile: real mm one tile of the look's picture covers."""
    x, z = np.meshgrid(np.linspace(*GARDEN_ENDS, 900), np.linspace(-32000, -300, 1000), indexing='ij')
    y = ground_height(x, z, feet)
    P = place(x, y, z)
    uv = np.stack([x / uv_tile, z / uv_tile], -1).reshape(-1, 2) if uv_tile else None
    surface(parts, 'ground', P[..., 0], P[..., 2], P[..., 1], look, uv)


LANTERN_SUNK = 12  # mm of its feet under the ground
LANTERN_OBJ = load_obj(MODEL['lantern'])  # mm, z up


def lantern(parts, snow=None):
    """The yukimi lantern, granite; returns its footprint (x, z, width, depth) and the middle of its fire box."""
    lx, lz = LANTERN
    at, unit = place(lx, -LANTERN_SUNK, lz), float(gmm(1))
    granite = speckled((.13, .12, .105), 61, .9)
    model = {name: (stand(V, at, unit, LANTERN_TURN), F) for name, (V, F) in LANTERN_OBJ.items()}
    for name, (V, F) in model.items():
        uv = np.stack([(V[:, 0] + .7 * V[:, 2]) / gmm(400), (V[:, 1] + .3 * V[:, 2]) / gmm(400)], -1)
        add(parts, name, V, F, granite, uv)
    if snow:
        for name, thick in (('kasa', 72), ('chudai', 20), ('hoju', 18)):
            snow_on(parts, name + '-snow', *model[name], float(gmm(thick)), snow, up=.3, over=.0 if name == 'kasa' else .6)
    composed(parts)
    feet, fire = LANTERN_OBJ['ashi'][0], LANTERN_OBJ['hibukuro'][0][:, 2]
    wide, deep = np.ptp(feet[:, 0]), np.ptp(feet[:, 1])
    return (lx, lz, wide, deep), place(lx, (fire.min() + fire.max()) / 2 - LANTERN_SUNK, lz)


def fence(parts, snow=None):
    """Kenninji-gaki: split canes, each its own shade and height; four rails; snow along the top, deep and thin."""
    bamboos = [principled(c, roughness=.5, specular=.3) for c in ((.23, .17, .08), (.17, .12, .055), (.12, .09, .045), (.2, .17, .10), (.09, .065, .032))]
    R = np.random.default_rng(7)
    t = np.linspace(.08, np.pi - .08, 6)
    canes = [([], []) for _ in bamboos]
    for i in range((GARDEN_ENDS[1] - GARDEN_ENDS[0]) // 43):
        V, F = canes[R.choice(len(bamboos), p=(.3, .28, .17, .17, .08))]
        k, cx, top = len(V), GARDEN_ENDS[0] + i * 43, FENCE_HIGH + R.uniform(-15, 45)
        for h in (-60, top):
            V += list(place(cx + 19 * np.cos(t), h, FENCE_Z + 16 * np.sin(t)))
        F += [[k + j, k + j + 1, k + 7 + j] for j in range(5)] + [[k + j, k + 7 + j, k + 6 + j] for j in range(5)]
    for i, ((V, F), look) in enumerate(zip(canes, bamboos)):
        add(parts, f'canes{i}', V, F, look)

    def pole(name, height, radius, out, look):
        xs, q = np.meshgrid(np.linspace(*GARDEN_ENDS, 3), np.linspace(-.3, np.pi + .3, 9), indexing='ij')
        P = place(xs, height + radius * np.cos(q - np.pi / 2), FENCE_Z + out + radius * np.sin(q))
        surface(parts, name, P[..., 0], P[..., 2], P[..., 1], look)

    for i, h in enumerate((150, 450, 840, 1230)):  # intervals from the ground 150, 300, 390, 390, then 150 to the top
        pole(f'rail{i}', h, 36, 22, bamboos[2])
    pole('tamabuchi', FENCE_HIGH + 55, 60, 20, bamboos[4])
    if snow:
        xs, q = np.meshgrid(np.linspace(*GARDEN_ENDS, 1800), np.linspace(0, np.pi, 10), indexing='ij')
        lie = 15 + 190 * np.clip(noise(xs / 420, q * .3 + 2, 31) - .2, 0, 1)
        P = place(xs, FENCE_HIGH + 95 + lie * np.sin(q), FENCE_Z + 20 + 78 * np.cos(q))
        surface(parts, 'fence-snow', P[..., 0], P[..., 2], P[..., 1], snow)


def build_garden(parts, season):
    """The garden every season shares, dressed as SEASONS[season] says; returns the lantern's fire."""
    spec = SEASONS[season]
    snow, leaf = spec['snow'], spec['leaf']
    feet = [(r[1], r[2], *rock(parts, i, *r, snow)) for i, r in enumerate(ROCKS)]
    foot, fire = lantern(parts, snow)
    ground(parts, feet + [foot], spec['ground'], spec.get('ground_tile'))
    fence(parts, snow)
    for i, (sx, sz, wide, high) in enumerate(SHRUBS):
        shrub(parts, f'bush{i}', sx, sz, wide, high, 100 + i, leaf, snow)
    wood_behind(parts, spec['wood'])
    if 'dress' in spec:  # what only this season has
        spec['dress'](parts, feet + [foot])
    return fire


# What a season changes. Light: elevations in degrees (the azimuth is ROOM.keyDir's, so the garden's shadows fall as the box's does),
# irradiances of sun and moon, radiance of the sky; the night's are stated per unit of candle_on_sheet, what the eye is adapted to.
_snow = principled((.82, .84, .88), roughness=.75, specular=.2)
SEASONS = {
    'winter': {
        'ground': _snow, 'snow': _snow,  # snow: what lies on the stones, lantern, fence and bushes; None: nothing does
        'leaf': diffuse((.028, .05, .032)),
        'wood': (('wood', lambda patch: 0, diffuse((.035, .055, .045))), ('wood-snow', lambda patch: 220 * patch - 120, diffuse((.34, .37, .4)))),
        'sun_elevation': 28., 'sun': (5.2, 4.3, 3.1),  # low and warm
        'day_sky': (.2, .27, .42),                      # cold; against the sun it sets how deep the shadows are
        'moon_elevation': 50., 'moon': (.219, .295, .419),  # a cold grey: the snow is not to be the most coloured thing on the page
        'night_sky': (.0118, .0176, .0311),
        'lamp': 19.,                                    # the lantern's: radiance per unit of candle_on_sheet, times (1, .56, .22)
    },
}
# ---- what stays in the garden all year besides the stones, lantern, fence and bushes: the chozubachi and the maple. Winter's spec takes
# them at its next bake (snow on the basin, bare boughs); until then its pictures are as they were.
CHOZUBACHI = (720, -2420, 25.)  # x, z, turn: right of the low stone and a step behind it, where one could kneel to it from the window side


def chozubachi(parts):
    """scripts/room/chozubachi.obj: the stone and the water in it. Returns (footprint, the meshes' triangles to strew on)."""
    x, z, turn = CHOZUBACHI
    looks = {'hachi': speckled((.045, .043, .036), 77, 1.3, roughness=.75, specular=.25), 'mizu': {'type': 'roughconductor', 'material': 'none', 'alpha': .015, 'specular_reflectance': rgb((.22, .25, .27))}}  # still water: the sky in it
    tops = []
    for name, (V, F) in load_obj(MODEL['chozubachi']).items():
        P = stand(V, (0, -25, 0), 1., turn)
        W = gmm(P) + place(x, 0, z)
        Q, G, _ = edge_split(W, F, CREASE)
        q = edge_split(P, F, CREASE)[0]
        uv = np.stack([(q[:, 0] + .7 * q[:, 2]) / 1200, (q[:, 1] + .45 * q[:, 2]) / 1200], -1)
        add(parts, f'choz-{name}', Q, G, looks[name], uv, True)
        tops.append((W, F))
    return (x, z, 490, 430), tops


def leaf_shapes(seed, lobes=(5, 7, 7), kinds=8):
    """A few maple leaves (イロハモミジ: deep lobes, the middle one longest), each a fan in the x-z plane, one unit long, slightly cupped."""
    R = np.random.default_rng(seed)
    out = []
    for k in range(kinds):
        n = int(R.choice(lobes))
        angles = np.linspace(-2.35, 2.35, n) + R.uniform(-.1, .1, n)
        long = (1 - .5 * (np.abs(angles) / 2.6) ** 1.4) * R.uniform(.85, 1.1, n)
        rim = []
        for i, (a, r) in enumerate(zip(angles, long)):
            if i:
                v = (angles[i - 1] + a) / 2
                rim.append((v, .24 * R.uniform(.8, 1.25)))
            rim += [(a - .17, r * .55), (a, r), (a + .17, r * .55)]
        rim = [(-2.9, .12)] + rim + [(2.9, .12)]
        V = np.array([[0, 0, 0]] + [[r * np.sin(a), 0, r * np.cos(a)] for a, r in rim])
        V[:, 1] = .16 * (V[:, 0] ** 2 + V[:, 2] ** 2) * R.uniform(-1, 1)
        F = np.array([[0, i, i + 1] for i in range(1, len(rim))] + [[0, len(rim), 1]])
        out.append((V, F))
    return out


class Leaves:
    """Many small leaves gathered into one mesh a colour. at, normal, heading: n x 3; size: n, plate units from stalk to tip."""

    def __init__(self, shapes):
        self.shapes, self.V, self.F = shapes, {}, {}

    def put(self, R, colors, at, normal, size):
        normal = normal / np.linalg.norm(normal, axis=1)[:, None]
        heading = R.normal(size=at.shape)
        heading -= normal * (heading * normal).sum(1)[:, None]
        heading /= np.linalg.norm(heading, axis=1)[:, None]
        side = np.cross(normal, heading)
        kind = R.integers(0, len(self.shapes), len(at))
        for c in np.unique(colors):
            for k, (V, F) in enumerate(self.shapes):
                pick = np.flatnonzero((colors == c) & (kind == k))
                if not len(pick):
                    continue
                W = at[pick, None] + size[pick, None, None] * (V[:, 0, None] * side[pick, None] + V[:, 1, None] * normal[pick, None] + V[:, 2, None] * heading[pick, None])
                have = sum(len(v) for v in self.V.setdefault(int(c), []))
                self.V[int(c)].append(W.reshape(-1, 3))
                self.F.setdefault(int(c), []).append((F[None] + len(V) * np.arange(len(pick))[:, None, None]).reshape(-1, 3) + have)

    def add(self, parts, name, looks):
        for c, V in self.V.items():
            add(parts, f'{name}{c}', np.concatenate(V), np.concatenate(self.F[c]), looks[c])


def leaf_look(color, through=.7):
    """A thin leaf the light comes through."""
    return {'type': 'principledthin', 'base_color': rgb(color), 'roughness': .65, 'diff_trans': through, 'spec_trans': 0., 'eta': 1.3}


def bough(parts, name, points, radii, look, sides=7):
    """A tapering limb through points (garden real mm)."""
    P = place(*np.array(points, float).T)
    # smooth the run between the points
    t = np.linspace(0, len(P) - 1, 8 * len(P))
    C = np.stack([np.interp(t, np.arange(len(P)), P[:, k]) for k in range(3)], -1)
    for _ in range(6):
        C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4
    r = gmm(np.interp(t, np.arange(len(P)), radii))
    d = np.gradient(C, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]
    a = np.cross(d, [0.31, 0.2, 0.93]); a /= np.linalg.norm(a, axis=1)[:, None]
    b = np.cross(d, a)
    q = np.arange(sides) / sides * 2 * np.pi
    V = (C[:, None] + r[:, None, None] * (np.cos(q)[None, :, None] * a[:, None] + np.sin(q)[None, :, None] * b[:, None])).reshape(-1, 3)
    F = []
    for i in range(len(C) - 1):
        for j in range(sides):
            p, n = i * sides + j, i * sides + (j + 1) % sides
            F += [[p, n, n + sides], [p, n + sides, p + sides]]
    add(parts, name, V, F, look, None, True)


# The maple: its trunk stands past the right of the desktop's frame, behind the bushes; two limbs reach in over the right of the garden.
# Pads: the flat sprays of an Acer palmatum's crown (middle x, y, z and radius in garden real mm), each hung on the named limb.
LIMBS = {
    'trunk': ([(4700, -100, -3900), (4550, 1100, -3850), (4350, 2000, -3700), (4500, 3200, -3900), (4300, 4600, -4100)], [170, 140, 110, 80, 40]),
    'low': ([(4450, 1500, -3800), (2600, 1700, -3400), (1550, 1650, -3150), (750, 1500, -2950), (50, 1350, -2850)], [75, 55, 38, 24, 9]),
    'high': ([(4380, 2400, -3750), (3400, 3000, -3900), (2400, 3300, -3700), (1400, 3300, -3600), (600, 3500, -3700)], [65, 48, 32, 20, 8]),
    'crown': ([(4450, 3100, -3900), (2600, 4600, -4200), (900, 5200, -4200), (-500, 5600, -4100), (-1600, 5700, -4100)], [70, 50, 34, 20, 8]),
}
PADS = [('low', 2100, 1500, -3050, 520), ('low', 1450, 1780, -3350, 560), ('low', 900, 1400, -2700, 430), ('low', 300, 1620, -3150, 420), 
        ('low', -50, 1320, -2780, 260), ('low', 1700, 1100, -2650, 380), ('low', 2700, 1300, -2900, 500), ('low', 3100, 1900, -3300, 560), 
        ('high', 3000, 2350, -3500, 600), ('high', 2150, 2750, -4000, 650), ('high', 1350, 2550, -3300, 480), ('high', 650, 2850, -3800, 500), 
        ('high', 100, 2750, -3550, 320), ('high', 4000, 2900, -3800, 700), ('high', 3100, 4100, -4300, 700), ('high', 1900, 4300, -4200, 520), 
        ('high', 4800, 1900, -3400, 650), ('high', 5200, 4400, -4200, 800), ('crown', 1500, 4700, -4300, 620), ('crown', 500, 5300, -4000, 640), 
        ('crown', -400, 5200, -4500, 520), ('crown', -1100, 6000, -4100, 600), ('crown', 900, 6200, -4300, 700), ('crown', 2100, 5300, -3900, 650), 
        ('crown', -200, 6600, -4200, 600), ('high', 1500, 1900, -3350, 420), ('low', 2100, 2050, -3100, 480), ('low', 1100, 2050, -3000, 360)]
LEAF_LONG = 75.  # mm stalk to tip (the blade is 35 to 60; a little over, so the star still reads at the garden's scale)


def maple(parts, colors, hang=1., density=1.):
    """colors: the looks of the leaves; which a leaf takes goes by where it is, so the colours run in patches."""
    R = np.random.default_rng(91)
    bark = diffuse((.075, .06, .047))
    for name, (points, radii) in LIMBS.items():
        bough(parts, f'limb-{name}', points, radii, bark, 9)
    leaves = Leaves(leaf_shapes(5))
    for i, (limb, px, py, pz, radius) in enumerate(PADS):
        points = np.array(LIMBS[limb][0], float)
        dense = np.stack([np.interp(np.linspace(0, len(points) - 1, 60), np.arange(len(points)), points[:, k]) for k in range(3)], -1)
        root = dense[np.argmin(np.linalg.norm(dense - [px, py, pz], axis=1))]
        middle = np.array((px, py, pz), float)
        twigs = []
        for j in range(5):  # twigs fanning out flat from the limb through the pad
            a = j / 5 * 6.283 + R.uniform(-.35, .35)
            tip = middle + np.array((np.cos(a), R.uniform(-.14, .06), np.sin(a) * .8)) * radius * R.uniform(.7, 1.15)
            elbow = (middle + tip) / 2 + R.normal(0, radius * .08, 3) + (0, radius * .06, 0)
            bough(parts, f'twig{i}-{j}', [root if j % 2 else (root + middle) / 2, (root + elbow) / 2 + R.normal(0, radius * .12, 3), elbow, tip + (0, -radius * .08, 0)], [18, 13, 8, 3], bark, 4)
            twigs.append((elbow, tip))
        count = int(density * radius ** 2 / 520)
        pick = R.integers(0, len(twigs), count)
        along = R.uniform(-.35, 1.08, count)[:, None]
        base = np.array([twigs[k][0] for k in pick]); tips = np.array([twigs[k][1] for k in pick])
        at = base + (tips - base) * along + R.normal(0, 1, (count, 3)) * (radius * .11, radius * .045, radius * .11)
        normal = np.stack([R.normal(0, .42, count), np.ones(count), R.normal(.12, .42, count)], -1)
        out = at - middle
        normal[:, [0, 2]] += hang * .45 * out[:, [0, 2]] / radius  # a spray's leaves tip down toward its rim
        patch = noise(at[:, 0] / 620 + 3, (at[:, 2] + at[:, 1]) / 520 + 9, 57, 3) + R.normal(0, .07, count)
        color = np.clip(((patch - .26) / .48 * len(colors)).astype(int), 0, len(colors) - 1)
        W = place(at[:, 0], at[:, 1], at[:, 2])
        leaves.put(R, color, W, normal, gmm(LEAF_LONG * R.uniform(.7, 1.2, count)))
    leaves.add(parts, 'momiji', colors)


def upon(meshes):
    """What lies uppermost over points of the ground: returns f(x, z in plate units) -> (y, normal, whether anything is there)."""
    one = {}
    for k, (V, F) in enumerate(meshes):
        add(one, f'catch{k}', V, F, diffuse((0, 0, 0)))
    scene = mi.load_dict({'type': 'scene', **one})

    def f(x, z):
        O = np.stack([x, np.full_like(x, 3000.), z], -1).astype(np.float32)
        si = scene.ray_intersect(mi.Ray3f(mi.Point3f(*O.T), mi.Vector3f(0, -1, 0)))
        n = np.array(si.n).T.astype(float)
        n[n[:, 1] < 0] *= -1
        return np.array(si.p).T[:, 1].astype(float), n, np.array(si.is_valid())
    return f


def fallen(parts, feet, things, colors):
    """敷き紅葉: thick under the boughs, gathered in drifts and at the feet of things, thinning away; some lie on the stones, the lantern
    and the water."""
    R = np.random.default_rng(23)
    spots = []
    for limb, px, py, pz, radius in PADS:  # under the tree: drifts of a few to a few dozen
        for _ in range(int(radius / 22)):
            c = R.normal((px - 200, pz + 150), radius * .75)
            n = int(R.gamma(1.6, 9)) + 2
            spots.append(c + R.normal(0, R.uniform(45, 150), (n, 2)))
    for sx, sz, wide, deep in feet:  # banked against what stands
        a = R.uniform(0, 6.283, 60)
        r = R.normal(1.15, .2, 60)
        spots.append(np.stack([sx + np.cos(a) * wide / 2 * r, sz + np.sin(a) * deep / 2 * r], -1))
    for _ in range(110):  # far from the tree, a few at a time
        c = R.uniform((-2900, -4500), (3200, -900))
        spots.append(c + R.normal(0, 90, (int(R.integers(1, 5)), 2)))
    xz = np.concatenate(spots)
    n = len(xz)
    y = ground_height(xz[:, 0], xz[:, 1], feet) + R.uniform(10, 24, n)
    at = place(xz[:, 0], y, xz[:, 1])
    leaves = Leaves(leaf_shapes(8))
    normal = np.stack([R.normal(0, .24, n), np.ones(n), R.normal(0, .24, n)], -1)
    patch = noise(xz[:, 0] / 500, xz[:, 1] / 400, 63, 3) + R.normal(0, .12, n)
    color = np.clip(((patch - .28) / .44 * len(colors)).astype(int), 0, len(colors) - 1)
    leaves.put(R, color, at, normal, gmm(LEAF_LONG * R.uniform(.6, 1.05, n)))
    hit_on = upon(things)
    for V, F in things:  # on the stones, the lantern's roof, the basin and its water: a few each, lying on the surface
        lo, hi = V.min(0), V.max(0)
        m = int(np.clip((hi[0] - lo[0]) * (hi[2] - lo[2]) / 160, 3, 14))
        x, z = R.uniform(lo[0], hi[0], m), R.uniform(lo[2], hi[2], m)
        y, normal, on = hit_on(x, z)
        on &= (y > lo[1] + .5 * (hi[1] - lo[1])) & (normal[:, 1] > .7)
        if on.any():
            P = np.stack([x, y + .5, z], -1)[on]
            leaves.put(R, R.integers(0, len(colors), len(P)), P, normal[on], gmm(LEAF_LONG * R.uniform(.55, .95, len(P))))
    leaves.add(parts, 'fallen', colors)


def moss_picture(dark, bright, brown, seed=3):
    """スギゴケ: a dense upright pile, patched dark and brownish, with yellower cushions here and there."""
    n = 1024
    u, v = np.meshgrid(np.arange(n) / n, np.arange(n) / n)
    broad, mid, fine = noise(u * 5, v * 5, seed, 4), noise(u * 17 + 7, v * 17 + 3, seed + 1, 3), noise(u * 64 + 1, v * 64 + 5, seed + 2, 2)
    a = np.array(dark) + (np.array(brown) - dark) * BL.smooth(.55, .75, mid)[..., None]
    a = a + (np.array(bright) - a) * BL.smooth(.55, .72, broad)[..., None]
    grain = np.random.default_rng(seed).random((n, n))
    grain = (grain + np.roll(grain, 1, 0) + np.roll(grain, 1, 1)) / 3
    return a * (1 + 1.1 * (grain - .5) + .7 * (fine - .5))[..., None]


def tufts(parts, feet, look, seed=31):
    """The pile of the moss where the window shows it: small upright blades, and cushions swelling out of it."""
    R = np.random.default_rng(seed)
    n = 90000
    x, z = R.uniform(-3200, 5200, n), R.uniform(-5200, -500, n)
    lump = noise(x / 230, z / 230, seed, 3)
    y = ground_height(x, z, feet) - 4
    high = R.uniform(12, 30, n) * (.5 + lump)
    wide = R.uniform(9, 17, n)
    turn = R.uniform(0, 6.283, n)
    V = []
    for k in range(3):
        a = turn + k * 2.094
        V.append(np.stack([x + np.cos(a) * wide, y, z + np.sin(a) * wide], -1))
    V.append(np.stack([x + R.normal(0, 8, n), y + high, z + R.normal(0, 8, n)], -1))
    V = np.stack(V, 1).reshape(-1, 3)
    F = (np.array([[0, 3, 1], [1, 3, 2], [2, 3, 0]])[None] + 4 * np.arange(n)[:, None, None]).reshape(-1, 3)
    W = place(V[:, 0], V[:, 1], V[:, 2])
    uv = np.stack([V[:, 0] / MOSS_TILE, V[:, 2] / MOSS_TILE], -1)
    add(parts, 'tufts', W, F, look, uv)


def foliage(parts, seed=41):
    """The clipped bushes' small leaves (サツキ), over their domes, so no bush is a smooth ball."""
    R = np.random.default_rng(seed)
    looks = [leaf_look(c, .35) for c in ((.035, .06, .03), (.055, .082, .036), (.075, .085, .038))]
    leaves = Leaves(leaf_shapes(12, lobes=(3,), kinds=4))
    for sx, sz, wide, high in SHRUBS:
        n = 3200
        a, h = R.uniform(0, 6.283, n), R.uniform(0, 1, n)
        t = np.arccos(h)
        D = np.stack([np.sin(t) * np.cos(a), np.cos(t), np.sin(t) * np.sin(a)], -1)
        r = 1.0 + .12 * (noise(a * 2, t * 5, seed, 3) - .5) + R.uniform(-.02, .07, n)
        P = D * r[:, None] * (wide / 2, high, wide / 2 * .87) + (sx, 0, sz)
        normal = D / (wide / 2, high, wide / 2) * 400 + R.normal(0, .7, (n, 3))
        leaves.put(R, R.integers(0, 3, n), place(P[:, 0], P[:, 1], P[:, 2]), normal, gmm(R.uniform(45, 80, n)))
    leaves.add(parts, 'satsuki', looks)


MOSS_TILE = 2600.  # real mm one tile of the moss picture covers
_moss = two({'type': 'principled', 'base_color': picture(moss_picture((.036, .055, .024), (.100, .118, .038), (.072, .058, .029)), 'repeat'), 'roughness': .9, 'specular': .12})
# 紅葉 of late November: the same tree goes from green through yellow and orange to red in patches. Deep, not bright.
AUTUMN = [(.105, .120, .040), (.300, .200, .050), (.320, .115, .032), (.235, .048, .026), (.135, .028, .022)]
FALLEN = [(.200, .135, .045), (.210, .085, .030), (.170, .045, .026), (.095, .032, .020), (.110, .062, .032)]


def dress_autumn(parts, feet):
    choz, tops = chozubachi(parts)
    maple(parts, [leaf_look(c) for c in AUTUMN], density=1.7)
    foliage(parts)
    tufts(parts, feet + [choz], _moss)
    things = [tops[0]]  # the stone; the water is left clear but for the few the boughs drop
    for name, (V, F) in load_obj(MODEL['stones']).items():
        x, z, size, turn = next(r[1:] for r in ROCKS if r[0] == name)
        P = stand((V - [*(V[:, :2].min(0) + V[:, :2].max(0)) / 2, 0]) * size, (0, -SUNK, 0), 1., turn)
        things.append((gmm(P) + place(x, 0, z), F))
    at, unit = place(LANTERN[0], -LANTERN_SUNK, LANTERN[1]), float(gmm(1))
    things.append((stand(LANTERN_OBJ['kasa'][0], at, unit, LANTERN_TURN), LANTERN_OBJ['kasa'][1]))
    fallen(parts, feet + [choz], things, [leaf_look(c, .25) for c in FALLEN])


SEASONS['autumn'] = {
    'ground': _moss, 'ground_tile': MOSS_TILE, 'snow': None,
    'leaf': diffuse((.022, .040, .024)),
    # the hills: evergreen, with yellow and orange crowns here and there
    'wood': (('wood', lambda patch: 0, diffuse((.022, .038, .028))), ('wood-gold', lambda patch: 420 * patch - 366, diffuse((.14, .092, .03))),
             ('wood-red', lambda patch: 420 * (1 - patch) - 424, diffuse((.085, .044, .028)))),
    'sun_elevation': 34., 'sun': (8.2, 6.4, 4.2), 'haze': .55,  # low and warm, the air clear
    'day_sky': (.2, .28, .44),
    # moss throws back a tenth of what snow does: the same moon reads as black, so the eye is given some of it back
    'moon_elevation': 50., 'moon': (.42, .56, .80), 'night_sky': (.022, .033, .058), 'lamp': 19.,
    'dress': dress_autumn,
}


LAMP_COLOR, LAMP_RADIUS = np.array((1., .56, .22)), 60.  # radius in real mm of the garden


# ---- light
def directions(h, w):
    """The directions of BL.room's envmap texels, and their solid angles."""
    v, u = np.meshgrid((np.arange(h) + .5) / h, (np.arange(w) + .5) / w, indexing='ij')
    th, ph = v * np.pi, u * 2 * np.pi
    return np.stack([np.sin(th) * np.sin(ph), np.cos(th), -np.sin(th) * np.cos(ph)], -1), (np.sin(th) * np.pi / h * 2 * np.pi / w)[..., None]


def environment(time_of):
    """The room's light from all round, out of ROOM."""
    day, key, win = BL.room(SITE)
    D, DW = directions(*win.shape[:2])
    falls = lambda img, n: (img * np.clip(D @ n, 0, None)[..., None] * DW).sum((0, 1))  # irradiance on a surface facing n
    if time_of == 'day':
        # The window's lobe, softened by the shoji's paper, carrying the key light too.
        own = SITE['env']['gain']['day'] * SITE['env']['scale'] * np.array(ROOM['key']['day']) * win * ROOM['window']['gain']['sharp']
        sun = np.array(ROOM['key']['day']) * ROOM['direct']['key']['day']['intensity']
        return (np.array(day) - own + win * (sun + falls(own, key)) / falls(win, key)[0])
    rise = BL.smooth(ROOM['sky']['horizon'], 1, D[..., 1])[..., None]
    night = np.array(ROOM['amb']['night']) * (ROOM['sky']['floor'] + ROOM['sky']['zenith'] * rise ** 2) + np.array(ROOM['key']['night']) * win * ROOM['window']['gain']['sharp']
    # Of the light on the middle of the sheet it gives ROOM.shadow.night.sky, the candle the rest: the share the page's shadow is cut by.
    share = ROOM['shadow']['night']['sky']
    return night * share / (1 - share) * candle_on_sheet() / (LUMA @ falls(night, np.array([0, 1., 0])))


def parallel(elevation, irradiance):
    """A sun or moon out in the garden, its azimuth that of ROOM.keyDir."""
    x, _, z = ROOM['keyDir']
    flat = np.array([x, z]) / np.hypot(x, z) * np.cos(np.radians(elevation))
    toward = (flat[0], np.sin(np.radians(elevation)), flat[1])
    return {'type': 'directional', 'direction': [float(-v) for v in toward], 'irradiance': rgb(irradiance)}


def scenes(season, light):
    """The room under the light from all round and its lamps, the garden black in it; and the garden alone under its sky, sun or moon and
    lantern (by night one scene serves night and moon)."""
    time_of, spec = 'day' if light == 'day' else 'night', SEASONS[season]
    garden = {}
    fire = build_garden(garden, season)
    black = diffuse((0, 0, 0))
    parts = {name: {**part, 'b': black} for name, part in garden.items()}
    desk(parts); sheet_of_paper(parts, time_of); window(parts); candlestick(parts)
    lamps = {'env': {'type': 'envmap', 'bitmap': mi.Bitmap(environment(time_of).astype(np.float32))}}
    if light == 'night':
        lamps['flame'] = flame_light()
    if time_of == 'day':
        sky = spec['day_sky']
        out = {'sky': parallel(spec['sun_elevation'], spec['sun'])}
    else:
        adapted = candle_on_sheet()
        sky = np.array(spec['night_sky']) * adapted
        out = {'sky': parallel(spec['moon_elevation'], np.array(spec['moon']) * adapted),
               'ember': {'type': 'sphere', 'center': list(map(float, fire)), 'radius': float(gmm(LAMP_RADIUS)), 'emitter': {'type': 'area', 'radiance': rgb(LAMP_COLOR * spec['lamp'] * adapted)}}}
    out['all-round'] = {'type': 'constant', 'radiance': rgb(sky)}
    return mi.load_dict({'type': 'scene', **lamps, **parts}), mi.load_dict({'type': 'scene', **out, **garden}), (parts, garden)


def trace(scene, cam, spp, per=64):
    per = min(per, math.ceil(spp / 3))  # at least three passes, or the specks cannot be told
    sizes = [min(per, spp - k) for k in range(0, spp, per)]
    integrator = mi.load_dict({'type': 'path', 'max_depth': DEPTH})
    passes = np.stack([np.array(mi.render(scene, sensor=cam, integrator=integrator, spp=n, seed=k))[..., :3] for k, n in enumerate(sizes)])
    total = np.average(np.minimum(passes, FIREFLY * np.median(passes, 0)), 0, sizes)
    return np.array(mi.OptixDenoiser(input_size=[total.shape[1], total.shape[0]])(mi.TensorXf(total.astype(np.float32))))


def seen_through(season_parts, layout):
    """For each pixel: the share in which the camera sees the garden past the room, how far beyond the window the garden there is (real mm
    of the garden, whether or not the room hides it), and the share in which it sees shoji paper."""
    parts, garden = season_parts
    indoor = {k: v for k, v in parts.items() if k not in garden}
    scenes_ = [mi.load_dict({'type': 'scene', **p}) for p in (indoor, garden, {k: v for k, v in indoor.items() if k.startswith('shoji') and k.endswith('paper')})]
    w, h = pixels(layout); ref = SITE['ref'][layout]; n = MASK_SAMPLES
    rows = []
    for top in range(0, h, 128):
        c, r = np.meshgrid((np.arange(w * n) + .5) / (w * n), (np.arange(top * n, min(top + 128, h) * n) + .5) / (h * n))
        O = (middle(layout) - VIEW * CAMERA_BACK + ((c - .5) * ref['w'])[..., None] * RIGHT + ((.5 - r) * ref['h'])[..., None] * UP).reshape(-1, 3).astype(np.float32)
        ray = mi.Ray3f(mi.Point3f(*O.T), mi.Vector3f(*[float(v) for v in VIEW]))
        hits = [s.ray_intersect(ray) for s in scenes_]
        t_in, t_out, t_paper = (np.where(np.array(si.is_valid()), np.array(si.t), np.inf) for si in hits)
        out = t_out < t_in
        depth = np.where(np.isfinite(t_out), (WINDOW_Z - np.nan_to_num(np.array(hits[1].p)[2])) / float(gmm(1)), 0)
        paper = (t_paper <= t_in + .01) & ~out
        share = lambda a: a.reshape(-1, n, w, n).mean((1, 3))
        rows.append(np.stack([share(out), share(depth), share(paper)], -1))
    return np.concatenate(rows).astype(np.float32)


# ---- tone
srgb = lambda c: np.where(c <= .0031308, 12.92 * c, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)


unsrgb = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)


def tone(c, exposure, bend, white):
    """Linear light to what the browser shows, the same curve for every pixel, on the brightest channel (hue kept), then sRGB.
    x / (1 + SHOULDER x) up to `bend` (exposed light); from there a logarithm that leaves it at the same slope and reaches 1 at `white`,
    so nothing clips and nothing creases."""
    c = np.maximum(c * exposure, 0)
    x = np.maximum(c.max(-1, keepdims=True), 1e-9)
    foot, slope = bend / (1 + SHOULDER * bend), (1 + SHOULDER * bend) ** -2
    lo, hi = 1e-6, 1e6  # the logarithm's scale s: slope * s * log(1 + (white - bend) / s) = 1 - foot
    for _ in range(80):
        s = math.sqrt(lo * hi)
        lo, hi = (s, hi) if slope * s * math.log1p((white - bend) / s) < 1 - foot else (lo, s)
    y = np.where(x <= bend, x / (1 + SHOULDER * x), foot + slope * s * np.log1p(np.maximum(x - bend, 0) / s))
    return np.clip(srgb(c * np.minimum(y, 1) / x), 0, 1)


LUMA = np.array((.2126, .7152, .0722))


def sheet_middle(a, layout):
    """The mean over a patch at the middle of the sheet (the box is not in the picture)."""
    (cx, cz), h = SHOIN['sheet']['at'], 6
    c, r = (int(v) for v in project((cx, PAPER_Y, cz), layout))
    return a[r - h:r + h + 1, c - h:c + h + 1].reshape(-1, 3).mean(0)


def paper_tile():
    return np.asarray(Image.open(ROOT / 'public' / SITE['paper']['tile']).convert('RGB'), float) / 255


def paper_srgb(time_of, tile):
    """The sheet as the page shows it, sRGB 0..1: the fibre tile (or its mean) over the colour."""
    paper = SITE['paper'][time_of]
    color = np.array([int(paper['color'][i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return color * (1 - paper['fibre']) + tile * paper['fibre']


def paper_target(time_of):
    """The sheet's colour as the page shows it, sRGB 0..255."""
    return paper_srgb(time_of, paper_tile().reshape(-1, 3).mean(0)) * 255


def traced(season, light, layout):
    path = WORK / f'{season}.{light}.{layout}.npy'
    note = path.with_suffix('.json')
    if not path.exists() or not note.exists() or json.loads(note.read_text('utf8'))['site'] != SITE['digests'][season]:
        sys.exit(f'bake {light} first: {path} is missing or was traced from other numbers of the site')
    return np.load(path).astype(np.float32)


def curve(time_of, exposure):
    """Where the time's curve bends and where it reaches white, in exposed light."""
    if time_of == 'day':
        return DAY_BEND, DAY_WHITE
    knee = float(unsrgb(np.array(NIGHT_BEND)))
    return knee / (1 - knee * SHOULDER), flame_radiance() * exposure


def exposure_for(season, time_of):
    """One exposure a time of day, so wide, tall, night and moon agree: the middle of the sheet as bright as the page's paper."""
    x = sheet_middle(traced(season, time_of, 'wide')[..., :3], 'wide')
    want = unsrgb(paper_target(time_of) / 255) @ LUMA
    lo, hi = 1e-3, 1e3
    for _ in range(40):
        e = math.sqrt(lo * hi)
        lo, hi = (e, hi) if unsrgb(tone(x, e, *curve(time_of, e))) @ LUMA < want else (lo, e)
    return float(e)


def air(a, season, time_of, layout):
    """The garden set back: softer and more the colour of the lit air the farther it is, the wood behind the fence most. a: a picture's
    npy. The garden's pass is whole under the room, so nothing of the window bleeds into it; the wood is blurred only with itself, so it
    does not bleed over the fence."""
    spec = SEASONS[season]
    c, depth = a[..., 3:6], a[..., 7:8]
    texel = SITE['ref'][layout]['texel']
    fence_at = -FENCE_Z
    reach = np.clip(depth / fence_at, 0, 1)
    near = blur(c, SOFT_NEAR * texel)
    out = near + (blur(c, SOFT_FAR * texel) - near) * reach
    wood = np.clip((depth - fence_at) / WOOD_BEHIND * 2 - .5, 0, 1)
    soft = blur(c * wood, SOFT_WOOD * texel) / np.maximum(blur(wood, SOFT_WOOD * texel), 1e-4)
    out = out * (1 - wood) + soft * wood
    haze = HAZE_NEAR + (HAZE_FAR - HAZE_NEAR) * reach + (HAZE_WOOD - HAZE_FAR) * wood
    # The lit air: the sky's radiance and what the sun or moon scatters alike all ways.
    if time_of == 'day':
        lit = np.array(spec['day_sky']) + np.array(spec['sun']) / (4 * np.pi)
    else:
        lit = (np.array(spec['night_sky']) + np.array(spec['moon']) / (4 * np.pi)) * candle_on_sheet()
    haze = haze * spec.get('haze', 1.)  # the season's air: 1 is winter's
    return out * (1 - haze) + lit * AIR_LIGHT * haze


def shown_as(season, light, layout):
    a = traced(season, light, layout)
    time_of = 'day' if light == 'day' else 'night'
    exposure = exposure_for(season, time_of)
    linear = a[..., :3] + air(a, season, time_of, layout) * a[..., 6:7]  # the room's pass is already its own share of the pixel
    return tone(linear, exposure, *curve(time_of, exposure)), a, exposure


def replace(path, write):
    """Writes beside `path` (into an open file), then swaps it in: a run that dies leaves no half file. Windows refuses the swap while
    something (the dev server, a browser) holds the old one open."""
    part = path.with_name(path.name + '.part')
    with open(part, 'wb') as to:
        write(to)
    for _ in range(10):
        try:
            return os.replace(part, path)
        except PermissionError:
            time.sleep(.5)
    path.write_bytes(part.read_bytes())  # held open for long: written in place, which such a reader allows
    part.unlink()


def develop(season, light, layout, facts):
    shown, a, exposure = shown_as(season, light, layout)
    im = Image.fromarray((shown * 255 + .5).astype(np.uint8))
    if light == 'moon':
        im = im.resize((round(im.width * MOON_SCALE), round(im.height * MOON_SCALE)), Image.LANCZOS)
    path = OUT / f'{season}.{light}.{layout}.avif'
    replace(path, lambda to: im.save(to, 'AVIF', quality=AVIF_QUALITY, speed=4))
    at = sheet_middle(shown, layout) * 255
    saved = np.asarray(Image.open(path).convert('RGB'), float)
    if light == 'moon':
        saved = np.asarray(Image.fromarray(saved.astype(np.uint8)).resize(pixels(layout), Image.BILINEAR), float)
    garden, paper = a[..., 6] > .99, a[..., 8] > .99
    paper &= a[..., :3].max(-1) < flame_radiance() / 2  # the flame stands in front of the shoji
    key = f'{season}.{light}.{layout}'
    facts[key] = {'size': im.size, 'bytes': path.stat().st_size, 'exposure': round(exposure, 4),
                  'sheet_rgb': [round(float(v)) for v in at], 'site_rgb': [round(float(v)) for v in paper_target('day' if light == 'day' else 'night')],
                  'garden_white_share': round(float((saved[garden].min(-1) >= 250).mean()), 4), 'garden_median_rgb': [int(v) for v in np.median(saved[garden], 0)],
                  'shoji_paper_max': int(saved[paper].max()), 'shoji_paper_p999': int(np.percentile(saved[paper].max(-1), 99.9))}
    print(season, light, layout, facts[key], flush=True)


def crops(season):
    """What a desktop shows of the wide picture (<season>-desktop-*.png), and its garden at the picture's own size (<season>-garden-*.png)."""
    view, texel = SITE['desktop'], SITE['ref']['wide']['texel']
    (left, top), (right, bottom) = (project(TARGET + RIGHT * u + UP * v, 'wide') for u, v in ((view['left'], view['top']), (view['right'], view['bottom'])))
    c = project(place(LANTERN[0], 500, LANTERN[1]), 'wide')[0]  # the garden crop is round the lantern
    for light in ('day', 'night'):
        im = Image.open(OUT / f'{season}.{light}.wide.avif').convert('RGB')
        im.crop((int(left), int(top), int(right), int(bottom))).save(WORK / f'{season}-desktop-{light}.png')
        im.crop((int(c - 336 * texel), int(top), int(c + 496 * texel), int(top + 352 * texel))).save(WORK / f'{season}-garden-{light}.png')


def contact_sheet(season):
    cell_w, label = 640, 22
    rows = [round((cell_w - 8) * pixels(l)[1] / pixels(l)[0]) for l in LAYOUTS]
    out = Image.new('RGB', (cell_w * len(LIGHTS), sum(rows) + label * len(rows)), (128, 0, 128))
    draw = ImageDraw.Draw(out)
    for i, light in enumerate(LIGHTS):
        for j, layout in enumerate(LAYOUTS):
            path = OUT / f'{season}.{light}.{layout}.avif'
            if path.exists():
                im = Image.open(path).convert('RGB'); im = im.resize((cell_w - 8, rows[j]), Image.LANCZOS)
                top = sum(rows[:j]) + label * j
                out.paste(im, (i * cell_w + 4, top + label))
                draw.text((i * cell_w + 6, top + 6), path.name, fill=(255, 255, 255))
    out.save(WORK / f'{season}-sheet.png')


def stamp(season, spp):
    """What a traced npy was made of: the site's numbers, this script and the samples."""
    return {'site': SITE['digests'][season], 'script': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(), 'spp': spp}


def bake(season, lights, spp, resume):
    night_garden = {}  # the moon's garden is the night's
    for light in lights:
        todo = [l for l in LAYOUTS if not (resume and (WORK / f'{season}.{light}.{l}.json').exists() and (WORK / f'{season}.{light}.{l}.npy').exists()
                                           and json.loads((WORK / f'{season}.{light}.{l}.json').read_text('utf8')) == stamp(season, spp))]
        if not todo:
            continue
        room, garden, parts = scenes(season, light)
        for layout in todo:
            t, cam = time.time(), camera(layout)
            seen = seen_through(parts, layout)
            indoor = trace(room, cam, spp)
            if light == 'day':
                out_there = trace(garden, cam, spp)
            elif light == 'moon' and layout in night_garden:
                out_there = night_garden[layout]
            else:
                out_there = night_garden[layout] = trace(garden, cam, spp * NIGHT_GARDEN, per=256)
            a = np.dstack([indoor, out_there, seen]).astype(np.float16)
            replace(WORK / f'{season}.{light}.{layout}.npy', lambda to: np.save(to, a))
            replace(WORK / f'{season}.{light}.{layout}.json', lambda to: to.write(json.dumps(stamp(season, spp)).encode()))
            print('traced', season, light, layout, round(time.time() - t, 1), 's', flush=True)


def main():
    global OUT, TMP
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument('season', choices=SEASONS)
    args.add_argument('lights', nargs='?', default=','.join(LIGHTS))
    args.add_argument('--spp', type=int, default=512)
    args.add_argument('--retone', action='store_true')
    args.add_argument('--resume', action='store_true', help='keep what was already traced from the same numbers, script and samples')
    args.add_argument('--out', type=Path, default=OUT, help='where the avif go')
    args = args.parse_args()
    asked = set(args.lights.split(','))
    if asked - set(LIGHTS):
        sys.exit(f'lights are {LIGHTS}')
    if 'night' in asked:
        asked.add('moon')
    lights = [l for l in LIGHTS if l in asked]  # night before moon
    season, OUT = args.season, args.out.resolve()
    TMP = WORK / 'tmp' / season
    for d in (OUT, TMP):
        d.mkdir(parents=True, exist_ok=True)
    needed = [(l, layout) for l in lights for layout in LAYOUTS] + ([('night', 'wide')] if 'moon' in lights else [])
    if args.retone or 'night' not in lights:  # fail before an hour's work, not after it
        for light, layout in needed:
            if args.retone or light == 'night' and 'night' not in lights:
                traced(season, light, layout)
    for layout in LAYOUTS:
        check_camera(layout)
    if not args.retone:
        bake(season, lights, args.spp, args.resume)
    measures, manifest = WORK / 'measures.json', OUT / 'manifest.json'
    facts = json.loads(measures.read_text('utf8')) if measures.exists() else {}
    made = json.loads(manifest.read_text('utf8')) if manifest.exists() else {}
    for light in lights:
        for layout in LAYOUTS:
            develop(season, light, layout, facts)
            at = WORK / f'{season}.{light}.{layout}.json'
            made.setdefault(season, {})[f'{season}.{light}.{layout}.avif'] = json.loads(at.read_text('utf8'))['site']
    replace(measures, lambda to: to.write(json.dumps(facts, indent=1).encode()))
    replace(manifest, lambda to: to.write((json.dumps(made, indent=1, sort_keys=True) + '\n').encode()))
    contact_sheet(season)
    if all((OUT / f'{season}.{light}.wide.avif').exists() for light in ('day', 'night')):
        crops(season)


if __name__ == '__main__':
    main()
