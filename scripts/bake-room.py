"""The room behind the box, path traced ahead of time (docs/plans/2026-12-25-shoin-room.md):
    python scripts/bake-room.py <season> [day,night,moon] [--spp N] [--retone] [--out DIR]
Needs Mitsuba 3, numpy, pillow and an NVIDIA GPU; about 10 to 25 s a picture on an RTX 4070 at the default 512 samples (six: two minutes).

The box and its shadow are not in the picture: the page draws them live over it (ADR 0051). Camera, frames, sheet, window, candle,
lights and paper colours are read from the site (scripts/room-places.mjs); what is only the room's (sizes, garden, sun) is named below.
Writes src/studies/toji/plate/room/<season>.<day|night|moon>.<wide|tall>.avif, and to .shots/shoin/bake/ the linear light of each (npy,
before exposure), measures.json and sheet.png. --retone rewrites the pictures from the npy without tracing.
night has the candle burning; moon is the same without flame or its light (the page cross-fades the two), so moon takes night's exposure:
bake night before (or with) moon.
"""
import argparse, importlib.util, json, subprocess, sys, time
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
LID_WIDTH_MM = 400.                      # the lid as a real box
MM = LID_WIDTH_MM / SITE['lidWidth']     # millimetres a plate unit
mm = lambda v: np.asarray(v, float) / MM  # real millimetres to plate units: things indoors
GARDEN_SCALE = .045                      # the camera has no perspective: the garden is built as a model of itself, small enough that
gmm = lambda v: mm(v) * GARDEN_SCALE     # a whole lantern shows over the yukimi shoji's bottom rail; real millimetres of the garden to plate units

WINDOW_Z = SHOIN['window']['z']
DESK_Y = PAPER_Y - float(mm(.6))         # the sheet lies on the desk, and is this thick
SILL_Y = DESK_Y + SHOIN['window']['sill']
GARDEN_Y = DESK_Y - float(gmm(900))      # the garden's ground

# A yukimi shoji (frame 30, bottom rail 90, kumiko 8: the table's ordinary akari-shoji); the leaf and pane sizes are rough, off photographs.
LEAF, LEAF_HEIGHT, LEAF_DEEP = 900., 1765., 30.
STILE, RAIL, KUMIKO, KUMIKO_ACROSS, KUMIKO_UP = 30., 90., 8., 225., 300.
GLASS_TOP = 600.                          # over the sill (rough, off photographs)

# ---- light
SUN_ELEVATION, MOON_ELEVATION = 32., 50.  # degrees; their azimuth is ROOM.keyDir's, so the garden's shadows fall as the box's does
SUN_IRRADIANCE = (4.0, 3.7, 3.1)
MOON_IRRADIANCE = (.30, .42, .70)
CANDELA = 1.0e6                           # plate units: irradiance at d is CANDELA / d²
EMBER = (np.array((1., .56, .22)) * 55, 60.)  # the lantern's light: radiance, radius in real mm of the garden
VIEW_MARGIN = 3.                          # plate units: the lantern and the stones stay this far under the top of the desktop's home view

# ---- the air in the garden: what is farther from the window is paler, colder and softer
HAZE_NEAR, HAZE_FAR = 4500., 18000.       # real mm beyond the window
HAZE_MAX = .1
HAZE_TINT = np.array((.9, .98, 1.14))     # of the garden's own mean brightness
BLUR_UNITS = 1.8                          # sigma at HAZE_FAR, plate units

# ---- picture
SHOULDER = .42                            # how hard the tone curve rolls the highlights off
GARDEN_WHITE = 247 / 255                  # by day the garden has its own exposure: all but its brightest 2% stay under this
NIGHT_KNEE, NIGHT_CEILING = 135 / 255, 198 / 255  # by night nothing but the flame is brighter: the gold on the box must be
PAPER_ALBEDO = .85                        # the sheet throws back this much of its colour as the page shows it (exposure makes up the rest)
AVIF_QUALITY = 70
FIREFLY = 2.                              # a pass may be this many times the passes' median at a pixel: rare paths come out as bright specks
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
    return round(ref['w'] * ref['texel']), round(ref['h'] * ref['texel'])


def project(point, layout):
    """Column and row, in pixels, where the picture shows a point."""
    (w, h), ref, d = pixels(layout), SITE['ref'][layout], np.asarray(point, float) - middle(layout)
    return (d @ RIGHT / ref['w'] + .5) * w, (.5 - d @ UP / ref['h']) * h


def camera(layout, scale=1):
    (w, h), ref = pixels(layout), SITE['ref'][layout]
    w, h = round(w * scale), round(h * scale)
    # Mitsuba's orthographic film spans ±1 across and ±h/w up: scale each so the frame is exactly ref's.
    to_world = mi.ScalarTransform4f().look_at(origin=list(map(float, middle(layout) - VIEW * CAMERA_BACK)), target=list(map(float, middle(layout))), up=[0, 1, 0]).scale([ref['w'] / 2, ref['h'] / 2 * w / h, 1])
    return mi.load_dict({'type': 'orthographic', 'near_clip': 1., 'far_clip': CAMERA_FAR, 'to_world': to_world, 'film': {'type': 'hdrfilm', 'width': w, 'height': h, 'rfilter': {'type': 'gaussian'}}})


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


TOPS = {}  # how high up the picture each mesh reaches


def add(parts, name, V, F, look, uv=None, smooth=False):
    path = TMP / f'{name}.ply'
    TOPS[name] = float(((np.asarray(V, float) - TARGET) @ UP).max())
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


def lathe(parts, name, at, profile, look, sides=48, wobble=0, turn=0., smooth=True, squash=(1, 1), spin=0.):
    """profile: (radius, height) from the bottom up, plate units. squash: x and z; spin: degrees about y, after squash."""
    t = np.arange(sides) / sides * 2 * np.pi + turn
    V = np.concatenate([np.stack([r * np.cos(t), np.full(sides, h), r * np.sin(t)], -1) for r, h in profile])
    if wobble:  # measured in the radius, so it looks the same at any size
        u = V / max(r for r, _ in profile)
        V[:, [0, 2]] *= 1 + wobble * (noise(u[:, 0] * 2 + 9, u[:, 2] * 2 + u[:, 1], 3) - .5)[:, None]
    q, F = len(profile), []
    for i in range(q - 1):
        for j in range(sides):
            a, b = i * sides + j, i * sides + (j + 1) % sides
            F += [[a, a + sides, b + sides], [a, b + sides, b]]
    c0, c1 = len(V), len(V) + 1
    V = np.concatenate([V, [[0, profile[0][1], 0], [0, profile[-1][1], 0]]])
    F += [[c0, j, (j + 1) % sides] for j in range(sides)] + [[c1, (q - 1) * sides + (j + 1) % sides, (q - 1) * sides + j] for j in range(sides)]
    c, s = np.cos(np.radians(spin)), np.sin(np.radians(spin))
    x, z = V[:, 0] * squash[0], V[:, 2] * squash[1]
    add(parts, name, np.stack([x * c + z * s, V[:, 1], z * c - x * s], -1) + np.asarray(at, float), F, look, None, smooth)


def noise_map(n, seed, scale):
    u, v = np.meshgrid(np.arange(n) / n, np.arange(n) / n)
    return noise(u * scale, v * scale, seed, 4)


def speckled(color, seed, contrast=.7, **k):
    """Stone: a colour with grains in it."""
    a = np.array(color) * (1 + contrast * (noise_map(256, seed, 40) - .5) + contrast * (noise_map(256, seed + 1, 6) - .5))[..., None]
    return two({'type': 'principled', 'base_color': picture(a, 'repeat'), 'roughness': .85, 'specular': .2, **k})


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
    cell = thick / 7
    lo, hi = V.min(0) - thick, V.max(0) + thick
    x, z = np.meshgrid(np.arange(lo[0], hi[0], cell), np.arange(lo[2], hi[2], cell))
    O = np.stack([x, np.full_like(x, hi[1] + 10), z], -1).reshape(-1, 3).astype(np.float32)
    si = scene.ray_intersect(mi.Ray3f(mi.Point3f(*O.T), mi.Vector3f(0, -1, 0)))
    H, ny, hit = (np.array(a).reshape(x.shape) for a in (si.p.y, si.n.y, si.is_valid()))
    holds = hit & (np.abs(ny) > up) & (H > V[:, 1].min() + over * np.ptp(V[:, 1]))
    m = blur(holds.astype(float), 2.2)
    filled = np.where(holds, H, -np.inf)
    for _ in range(14):  # the rim takes the height of the edge it hangs from
        near = np.max([np.roll(filled, d, a) for d in (-1, 1) for a in (0, 1)], 0)
        filled = np.where(np.isfinite(filled), filled, near)
    filled = np.where(np.isfinite(filled), filled, 0)
    deep = thick * BL.smooth(.2, .75, m) * (.75 + .5 * noise(x / thick / 2 + 7, z / thick / 2 + 3, 41))
    y = blur(filled, 1.5) + deep
    n, k = x.shape
    i = np.arange(n * k).reshape(n, k)
    on = (m > .2) & (filled != 0)
    q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1)[on[:-1, :-1] & on[1:, :-1] & on[1:, 1:] & on[:-1, 1:]]
    if len(q):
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
    half, front = float(mm(1400)), float(mm(1400))
    x, z = np.meshgrid([-half, half], [WINDOW_Z, front], indexing='ij')
    board = wood_map(1400, 4096, 2800, (front - WINDOW_Z) * MM, 5)
    look = two({'type': 'principled', 'base_color': picture(board), 'roughness': .3, 'specular': .4, 'clearcoat': .4, 'clearcoat_gloss': .9})
    add(parts, 'desk', np.stack([x, np.full_like(x, DESK_Y), z], -1).reshape(-1, 3), [[0, 1, 3], [0, 3, 2]], look, np.array([[0, 0], [0, 1], [1, 0], [1, 1]], float))


def sheet_of_paper(parts, time_of):
    """The page's sheet (colour and fibre tile as backdrop.js lays them), torn at the edges and lifting a little."""
    paper = SITE['paper'][time_of]
    tile = np.asarray(Image.open(ROOT / 'public' / SITE['paper']['tile']).convert('RGB'), float) / 255
    color = np.array([int(paper['color'][i:i + 2], 16) for i in (1, 3, 5)]) / 255
    shown = color * (1 - paper['fibre']) + tile * paper['fibre']
    albedo = np.where(shown <= .04045, shown / 12.92, ((shown + .055) / 1.055) ** 2.4) * PAPER_ALBEDO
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
    """The sill and two yukimi shoji, parted at SHOIN.window.open[0]: the left one's little screen is down, the right one's is up and its glass shows the garden."""
    wood = principled((.13, .075, .04), roughness=.45, specular=.35)
    washi = thin((.86, .83, .76), .9)
    half = float(mm(1400))
    boxes(parts, 'sill', [(-half, DESK_Y - float(mm(20)), WINDOW_Z - SHOIN['window']['deep'], half, SILL_Y, WINDOW_Z)], wood)
    leaf, height, stile, rail, bar, across, up, pane, deep = (float(mm(v)) for v in (LEAF, LEAF_HEIGHT, STILE, RAIL, KUMIKO, KUMIKO_ACROSS, KUMIKO_UP, GLASS_TOP, LEAF_DEEP))
    front, back = WINDOW_Z - float(mm(2)), WINDOW_Z - float(mm(2)) - deep
    middle, top, foot = (front + back) / 2, SILL_Y + height, SILL_Y + rail

    def quad(name, x0, x1, y0, y1, z, look):
        add(parts, name, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [[0, 1, 2], [0, 2, 3]], look)

    join = SHOIN['window']['open'][0]
    for name, x0, glass in (('shoji-left', join - leaf, False), ('shoji-right', join, True)):
        x1 = x0 + leaf
        paper = SILL_Y + pane if glass else foot  # where the paper starts
        frame = [(x0, SILL_Y, back, x0 + stile, top, front), (x1 - stile, SILL_Y, back, x1, top, front), (x0, SILL_Y, back, x1, foot, front)]
        if glass:
            frame.append((x0, paper - stile, back, x1, paper, front))
            quad('glass-pane', x0 + stile, x1 - stile, foot, paper - stile, middle, {'type': 'thindielectric', 'int_ior': 1.5})
        kumiko = (middle, middle + bar)
        frame += [(x - bar / 2, paper, kumiko[0], x + bar / 2, top, kumiko[1]) for x in np.arange(x0 + across, x1 - stile, across)]
        frame += [(x0, y, kumiko[0], x1, y + bar, kumiko[1]) for y in np.arange(foot + up, top, up) if y > paper]
        boxes(parts, name + '-frame', frame, wood)
        quad(name + '-paper', x0, x1, paper, top, middle, washi)


def candlestick(parts):
    """scripts/room/shokudai.obj, standing on the desk under ROOM.candle.at."""
    x, _, z = ROOM['candle']['at']
    looks = {'dai': principled((.035, .03, .027), metallic=.8, roughness=.42), 'rosoku': diffuse((.75, .68, .52)), 'shin': diffuse((.02, .015, .01))}
    for name, (V, F) in load_obj(ROOT / 'scripts/room/shokudai.obj').items():
        add(parts, name, stand(V, (x, PAPER_Y, z), float(mm(1))), F, looks[name])


def flame_size():
    """Half height: from the wax's top to ROOM.candle.at. Half width: ROOM.candle.flame is the half size the site casts its shadows with, their geometric mean."""
    wax_top = load_obj(ROOT / 'scripts/room/shokudai.obj')['rosoku'][0][:, 2].max()  # the model is in mm, z up
    hh = ROOM['candle']['at'][1] - PAPER_Y - float(mm(wax_top))
    assert hh > 0, 'the flame of ROOM.candle.at is under the wax of shokudai.obj'
    return ROOM['candle']['flame'] ** 2 / hh, hh


def flame_light():
    hw, hh = flame_size()
    n, m = 24, 16
    t, p = np.meshgrid(np.linspace(0, np.pi, m + 1), np.arange(n) / n * 2 * np.pi, indexing='ij')
    V = np.stack([np.sin(t) * np.cos(p) * hw, np.cos(t) * hh, np.sin(t) * np.sin(p) * hw], -1).reshape(-1, 3)
    q = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m) for j in range(n)]
    BL.write_ply(TMP / 'flame.ply', V + ROOM['candle']['at'], np.array([f for a, b, c, d in q for f in ((a, b, c), (a, c, d))]))
    radiance = np.array(ROOM['candle']['color']) * CANDELA / (np.pi * hw * hh)
    return {'type': 'ply', 'filename': str(TMP / 'flame.ply'), 'emitter': {'type': 'area', 'radiance': rgb(radiance)}}


# ---- the garden, by season. Its own frame: real millimetres, x along the window, y over the garden's ground, z out from the window (negative).
def place(x, y, z):
    return np.stack(np.broadcast_arrays(gmm(x), GARDEN_Y + gmm(y), WINDOW_Z + gmm(z)), -1)


LANTERN = (-2030, -5380)   # its foot: the picture shows it at 62-72% of a desktop's width (checked)
LANTERN_TURN = 12.
# x, z of the foot; width, depth, height; lean along x; seed. A sanzon group left of the lantern and two low ones.
ROCKS = [(-3090, -5390, 540, 420, 660, .14, 3), (-2760, -5720, 450, 340, 440, -.2, 8), (-3400, -5290, 400, 300, 340, -.12, 5),
         (-1040, -5390, 600, 380, 220, .12, 11), (65, -5550, 430, 330, 180, -.18, 17)]
GARDEN_ENDS = (-14000, 16000)  # ground, fence and hedges along the window: past what the widest stage shows
FENCE_Z = -6300
HEDGES = [(-9100, 1400, 900), (-14500, 1300, 1100), (-22000, 1700, 1400)]  # z, height, depth


def rock(parts, i, x, z, wide, deep, high, lean, seed, snow):
    """A standing stone: a few rough sides and flat faces, leaning."""
    R = np.random.default_rng(seed)
    sides = int(R.integers(5, 8))
    turn = R.uniform(0, 6.28)
    V = []
    for level, r in ((-.1, .95), (.2, 1.), (.55, .9), (.8, .78), (1., .46)):
        t = turn + np.arange(sides) / sides * 2 * np.pi + R.uniform(-.25, .25, sides)
        k = r * R.uniform(.55, 1.3, sides)
        V.append(np.stack([np.cos(t) * k * wide / 2 + lean * level * high, (level + R.uniform(-.13, .13, sides) * (level > 0)) * high, np.sin(t) * k * deep / 2], -1))
    V = np.concatenate(V + [[[lean * high * 1.08, high * 1.06, 0]]])
    F = []
    for a in range(4):
        for j in range(sides):
            p, q = a * sides + j, a * sides + (j + 1) % sides
            F += [[p, p + sides, q + sides], [p, q + sides, q]]
    F += [[4 * sides + j, len(V) - 1, 4 * sides + (j + 1) % sides] for j in range(sides)]
    W = gmm(V) + place(x, 0, z)
    F = np.array(F)
    add(parts, f'rock{i}', W, F, speckled((.05, .05, .047), seed))
    snow_on(parts, f'rock{i}-snow', W, F, float(gmm(85)), snow, up=.45, over=.68)


def mound(parts, name, x, z, high, deep, seed, leaf, snow):
    """A clipped hedge along the window, snow on its top."""
    xs, t = np.meshgrid(np.linspace(*GARDEN_ENDS, 1300), np.linspace(0, np.pi, 28), indexing='ij')
    c, s = np.cos(t), np.sin(t)
    swell = 1 + .28 * (noise(xs / 900 + seed, t * 1.3, seed) - .5)
    y, w = high * s ** .45 * swell, z + deep / 2 * np.sign(c) * np.abs(c) ** .6 * swell
    fine = noise(xs / 160, t * 8, seed + 1) - .5
    P = place(xs, y + 230 * fine * s, w + 230 * fine * c)
    surface(parts, name, P[..., 0], P[..., 2], P[..., 1], leaf)
    parts[name]['face_normals'] = True
    xs, t = np.meshgrid(np.linspace(*GARDEN_ENDS, 1300), np.linspace(.2, .8, 18) * np.pi, indexing='ij')
    c, s = np.cos(t), np.sin(t)
    swell = 1 + .28 * (noise(xs / 900 + seed, t * 1.3, seed) - .5)
    ragged = noise(xs / 230, t * 3, seed + 2)
    lie = np.sin((t / np.pi - .2) / .6 * np.pi).clip(0) ** .3 * (130 + 150 * ragged)
    P = place(xs, high * s ** .45 * swell + lie, z + deep / 2 * np.sign(c) * np.abs(c) ** .6 * swell)
    surface(parts, name + '-snow', P[..., 0], P[..., 2], P[..., 1], snow)


def winter(parts):
    snow = principled((.82, .84, .89), roughness=.75, specular=.2)
    bamboo = principled((.17, .13, .065), roughness=.55, specular=.3)
    leaf = diffuse((.008, .017, .009))
    lx, lz = LANTERN

    # snow on the ground: long soft swells, a hollow and a drift round every foot
    x, z = np.meshgrid(np.linspace(*GARDEN_ENDS, 900), np.linspace(-32000, -300, 1000), indexing='ij')
    y = 110 * (noise(x / 1100 + 5, z / 1100 + 3, 21, 3) - .5) + 14 * (noise(x / 140, z / 140, 22) - .5)
    for sx, sz, wide, deep in [(r[0], r[1], r[2], r[3]) for r in ROCKS] + [(lx, lz, 520, 520)]:
        d = np.hypot((x - sx) / (wide / 2), (z - sz) / (deep / 2))
        y = y + 75 * np.exp(-((d - 1.25) / .45) ** 2) - 14 * np.exp(-((d - .8) / .2) ** 2)
    P = place(x, y, z)
    surface(parts, 'ground', P[..., 0], P[..., 2], P[..., 1], snow)

    for i, r in enumerate(ROCKS):
        rock(parts, i, *r, snow)

    # the yukimi lantern, granite, snow on its roof, its ledge and its jewel
    at, unit = place(lx, -15, lz), float(gmm(1))
    granite = speckled((.15, .14, .125), 61, .9)
    model = {name: (stand(V, at, unit, LANTERN_TURN), F) for name, (V, F) in load_obj(ROOT / 'scripts/room/lantern.obj').items()}
    for name, (V, F) in model.items():
        uv = np.stack([(V[:, 0] + .7 * V[:, 2]) / gmm(400), (V[:, 1] + .3 * V[:, 2]) / gmm(400)], -1)
        add(parts, name, V, F, granite, uv)
    for name, thick in (('kasa', 90), ('chudai', 35), ('hoju', 28)):
        snow_on(parts, name + '-snow', *model[name], float(gmm(thick)), snow, up=.3, over=.0 if name == 'kasa' else .6)

    standing = ('rock', 'ashi', 'chudai', 'hibukuro', 'kasa', 'hoju')
    tops = {n: round(v) for n, v in TOPS.items() if n in parts and n.startswith(standing) and not n.endswith('-under')}
    print('tops', tops, 'view top', round(SITE['desktop']['top']))
    assert max(tops.values()) <= SITE['desktop']['top'] - VIEW_MARGIN, 'the desktop cuts the lantern or a stone'

    # kenninji-gaki: split canes side by side, four rails, a cap, snow along it
    t = np.linspace(.08, np.pi - .08, 6)
    V, F = [], []
    for i, extra in enumerate(np.random.default_rng(7).random((GARDEN_ENDS[1] - GARDEN_ENDS[0]) // 41)):
        k, cx = len(V), GARDEN_ENDS[0] + i * 41
        for h in (-60, 1390 + 10 * extra):
            V += list(place(cx + 20 * np.cos(t), h, FENCE_Z + 16 * np.sin(t)))
        F += [[k + j, k + j + 1, k + 7 + j] for j in range(5)] + [[k + j, k + 7 + j, k + 6 + j] for j in range(5)]
    add(parts, 'canes', V, F, bamboo)
    def pole(name, height, radius, look):
        xs, q = np.meshgrid(np.linspace(*GARDEN_ENDS, 3), np.linspace(-.3, np.pi + .3, 9), indexing='ij')
        P = place(xs, height + radius * np.cos(q - np.pi / 2), FENCE_Z + 20 + radius * np.sin(q))
        surface(parts, name, P[..., 0], P[..., 2], P[..., 1], look)

    lashed = principled((.055, .04, .022), roughness=.6, specular=.2)
    for i, h in enumerate((150, 450, 840, 1230)):  # intervals from the ground 150, 300, 390, 390, then 150 to the top
        pole(f'rail{i}', h, 36, lashed)
    pole('tamabuchi', 1420, 55, principled((.12, .09, .05), roughness=.5, specular=.3))
    xs, q = np.meshgrid(np.linspace(*GARDEN_ENDS, 1200), np.linspace(0, np.pi, 10), indexing='ij')
    P = place(xs, 1465 + (30 + 70 * noise(xs / 260, q * .4 + 2, 31)) * np.sin(q), FENCE_Z + 20 + 75 * np.cos(q))
    surface(parts, 'fence-snow', P[..., 0], P[..., 2], P[..., 1], snow)

    for i, (hz, high, deep) in enumerate(HEDGES):
        mound(parts, f'hedge{i}', 0, hz, high, deep, 51 + 3 * i, leaf, snow)
    return place(lx, 540, lz)  # the middle of the lantern's fire box


SEASONS = {'winter': winter}


# ---- light
def directions(h=256, w=512):
    """The directions of BL.room's envmap texels, and their solid angles."""
    v, u = np.meshgrid((np.arange(h) + .5) / h, (np.arange(w) + .5) / w, indexing='ij')
    th, ph = v * np.pi, u * 2 * np.pi
    return np.stack([np.sin(th) * np.sin(ph), np.cos(th), -np.sin(th) * np.cos(ph)], -1), (np.sin(th) * np.pi / h * 2 * np.pi / w)[..., None]


def environment(time_of):
    """The room's light from all round, out of ROOM."""
    D, DW = directions()
    falls = lambda img, n: (img * np.clip(D @ n, 0, None)[..., None] * DW).sum((0, 1))  # irradiance on a surface facing n
    day, key, win = BL.room(SITE)
    if time_of == 'day':
        # The window's lobe, softened by the shoji's paper, carrying the key light too.
        own = SITE['env']['gain']['day'] * SITE['env']['scale'] * np.array(ROOM['key']['day']) * win * ROOM['window']['gain']['sharp']
        sun = np.array(ROOM['key']['day']) * ROOM['direct']['key']['day']['intensity']
        return (np.array(day) - own + win * (sun + falls(own, key)) / falls(win, key)[0])
    rise = BL.smooth(ROOM['sky']['horizon'], 1, D[..., 1])[..., None]
    night = np.array(ROOM['amb']['night']) * (ROOM['sky']['floor'] + ROOM['sky']['zenith'] * rise ** 2) + np.array(ROOM['key']['night']) * win * ROOM['window']['gain']['sharp']
    # Its share of the paper's light under the box's middle is ROOM.shadow.night.sky, the rest being the candle's.
    (cx, cz), share = SHOIN['sheet']['at'], ROOM['shadow']['night']['sky']
    away = np.array(ROOM['candle']['at'], float) - [cx, PAPER_Y, cz]
    candle = CANDELA * away[1] / np.linalg.norm(away) ** 3
    return night * share / (1 - share) * candle / falls(night, np.array([0, 1., 0])).mean()


def parallel(elevation, irradiance):
    """A sun or moon out in the garden, its azimuth that of ROOM.keyDir."""
    x, _, z = ROOM['keyDir']
    flat = np.array([x, z]) / np.hypot(x, z) * np.cos(np.radians(elevation))
    toward = (flat[0], np.sin(np.radians(elevation)), flat[1])
    return {'type': 'directional', 'direction': [float(-v) for v in toward], 'irradiance': rgb(irradiance)}


def scenes(season, light):
    """The whole room under the light from all round and its lamps; and the garden alone under the sun or moon, which do not come indoors."""
    time_of = 'day' if light == 'day' else 'night'
    garden = {}
    ember = SEASONS[season](garden)
    parts = dict(garden)
    desk(parts); sheet_of_paper(parts, time_of); window(parts); candlestick(parts)
    lamps = {'env': {'type': 'envmap', 'bitmap': mi.Bitmap(environment(time_of).astype(np.float32))}}
    if time_of == 'night':
        lamps['ember'] = {'type': 'sphere', 'center': list(map(float, ember)), 'radius': float(gmm(EMBER[1])), 'emitter': {'type': 'area', 'radiance': rgb(EMBER[0])}}
    if light == 'night':
        lamps['flame'] = flame_light()
    sky = parallel(SUN_ELEVATION, SUN_IRRADIANCE) if time_of == 'day' else parallel(MOON_ELEVATION, MOON_IRRADIANCE)
    return mi.load_dict({'type': 'scene', **lamps, **parts}), mi.load_dict({'type': 'scene', 'sky': sky, **garden}), (parts, garden)


def trace(scene, cam, spp, per=64):
    integrator = mi.load_dict({'type': 'path', 'max_depth': DEPTH})
    n = max(1, spp // per)
    passes = np.stack([np.array(mi.render(scene, sensor=cam, integrator=integrator, spp=min(per, spp), seed=s))[..., :3] for s in range(n)])
    total = np.minimum(passes, FIREFLY * np.median(passes, 0)).mean(0) if n > 2 else passes.mean(0)
    return np.array(mi.OptixDenoiser(input_size=[total.shape[1], total.shape[0]])(mi.TensorXf(total.astype(np.float32))))


def seen_through(season_parts, layout):
    """For each pixel: the share in which the camera sees the garden (glass is no wall), how far beyond the window that is in the
    garden's real mm, and the share in which it sees shoji paper."""
    indoor = {k: v for k, v in season_parts[0].items() if k not in season_parts[1] and not k.startswith('glass')}
    scenes_ = [mi.load_dict({'type': 'scene', **p}) for p in (indoor, season_parts[1], {k: v for k, v in indoor.items() if k.startswith('shoji') and k.endswith('paper')})]
    w, h = pixels(layout); ref = SITE['ref'][layout]; n = 2
    c, r = np.meshgrid((np.arange(w * n) + .5) / (w * n), (np.arange(h * n) + .5) / (h * n))
    O = (middle(layout) - VIEW * CAMERA_BACK + ((c - .5) * ref['w'])[..., None] * RIGHT + ((.5 - r) * ref['h'])[..., None] * UP).reshape(-1, 3).astype(np.float32)
    ray = mi.Ray3f(mi.Point3f(*O.T), mi.Vector3f(*[float(v) for v in VIEW]))
    hits = [s.ray_intersect(ray) for s in scenes_]
    t_in, t_out, t_paper = (np.where(np.array(si.is_valid()), np.array(si.t), np.inf) for si in hits)
    out = t_out < t_in
    depth = np.where(out, (WINDOW_Z - np.nan_to_num(np.array(hits[1].p)[2])) / float(gmm(1)), 0)
    paper = (t_paper <= t_in + .01) & ~out
    share = lambda a: a.reshape(h, n, w, n).mean((1, 3))
    return np.stack([share(out), share(depth), share(paper)], -1).astype(np.float32)


# ---- tone
srgb = lambda c: np.where(c <= .0031308, 12.92 * c, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)


unsrgb = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)


def tone(c, exposure, ceiling=None, hottest=None):
    """Linear light to what the browser shows: highlights rolled off by the brightest channel (hue kept), then sRGB.
    ceiling: (knee, top) in display values that the brightest channel bends under and never passes; from the knee up to `hottest` (exposed,
    linear) it climbs by the logarithm, so a paper lit from close by keeps its fall-off instead of going flat at the top."""
    c = np.maximum(c * exposure, 0)
    bright = c.max(-1, keepdims=True)
    c = c / (1 + bright * SHOULDER)
    peak = np.maximum(c.max(-1, keepdims=True), 1e-9)
    if ceiling:
        knee, top = (float(unsrgb(np.array(v))) for v in ceiling)
        start = knee / (1 - knee * SHOULDER)  # the exposed light that shows as the knee
        climb = np.log(np.maximum(bright, start) / start) / np.log(max(hottest, 2 * start) / start)
        held = np.where(peak > knee, knee + (top - knee) * np.minimum(climb, 1), peak)
    else:
        held = np.minimum(peak, 1)  # by day too, a clipped pixel keeps its hue
    return np.clip(srgb(c * held / peak), 0, 1)


LUMA = np.array((.2126, .7152, .0722))


def sheet_middle(a, layout):
    """The mean over a patch at the middle of the sheet (the box is not in the picture)."""
    (cx, cz), h = SHOIN['sheet']['at'], 6
    c, r = (int(v) for v in project((cx, PAPER_Y, cz), layout))
    return a[r - h:r + h + 1, c - h:c + h + 1].reshape(-1, 3).mean(0)


def paper_target(time_of):
    """The sheet's colour as the page shows it, sRGB 0..255: the fibre tile's mean over the colour."""
    paper = SITE['paper'][time_of]
    tile = np.asarray(Image.open(ROOT / 'public' / SITE['paper']['tile']).convert('RGB'), float).reshape(-1, 3).mean(0)
    return np.array([int(paper['color'][i:i + 2], 16) for i in (1, 3, 5)]) * (1 - paper['fibre']) + tile * paper['fibre']


def exposure_for(season, time_of):
    """One exposure a time of day, so wide, tall, night and moon agree: the middle of the sheet as bright as the page's paper."""
    path = WORK / f'{season}.{time_of}.wide.npy'
    if not path.exists():
        sys.exit(f'bake {time_of} first: {path} is missing')
    x = sheet_middle(np.load(path)[..., :3].astype(float), 'wide')
    t = paper_target(time_of) / 255
    y = np.where(t <= .04045, t / 12.92, ((t + .055) / 1.055) ** 2.4) @ LUMA
    spare = x @ LUMA - y * x.max() * SHOULDER
    assert spare > 0, 'the tone curve cannot reach the paper colour: lower SHOULDER'
    return float(y / spare)


def air(a, layout, mean):
    """The garden's far things paler, colder and softer; `a`: linear rgb, share outdoors, depth, paper;
    mean: the garden's mean brightness, the wide picture's for both, so they agree."""
    c, share, depth = a[..., :3], a[..., 3:4], a[..., 4:5] / np.maximum(a[..., 3:4], 1e-3)
    far = np.clip((depth - HAZE_NEAR) / (HAZE_FAR - HAZE_NEAR), 0, 1)
    sigma = BLUR_UNITS * SITE['ref'][layout]['texel']
    soft = blur(c * share, sigma) / np.maximum(blur(share, sigma), 1e-4)
    out = c * (1 - far) + soft * far
    out = out * (1 - HAZE_MAX * far) + HAZE_TINT * mean * HAZE_MAX * far
    return c * (1 - share) + out * share


def garden_exposure(season, time_of, exposure):
    """By day the garden is exposed on its own, so its snow keeps its form; by night the room's exposure."""
    if time_of != 'day':
        return exposure
    a = np.load(WORK / f'{season}.{time_of}.wide.npy').astype(np.float32)
    bright = np.percentile(a[..., :3].max(-1)[a[..., 3] > .99], 98)
    y = ((GARDEN_WHITE + .055) / 1.055) ** 2.4
    return float(min(exposure, y / (1 - y * SHOULDER) / bright))


def flame_mask(layout):
    """1 where the picture shows the flame."""
    (w, h), ref, (hw, hh) = pixels(layout), SITE['ref'][layout], flame_size()
    c, r = project(ROOM['candle']['at'], layout)
    x, y = np.meshgrid(np.arange(w) + .5, np.arange(h) + .5)
    d = np.hypot((x - c) / (hw * w / ref['w'] + 1), (y - r) / (hh * h / ref['h'] + 1))
    return np.clip(2 - d, 0, 1)[..., None]


def shown_as(season, light, layout):
    a = np.load(WORK / f'{season}.{light}.{layout}.npy').astype(np.float32)
    time_of = 'day' if light == 'day' else 'night'
    exposure = exposure_for(season, time_of)
    share = a[..., 3:4]
    w = np.load(WORK / f'{season}.{light}.wide.npy').astype(np.float32)
    linear = air(a, layout, (w[..., :3] @ LUMA)[w[..., 3] > .99].mean())
    lit = linear * (exposure + (garden_exposure(season, time_of, exposure) - exposure) * share)
    if time_of == 'day':
        shown = tone(lit, 1)
    else:
        n = np.load(WORK / f'{season}.night.wide.npy').astype(np.float32)  # the wide picture's, for all four: they must agree
        hottest = float(np.percentile(n[..., :3].max(-1)[(n[..., 5] > .99) & (blur(flame_mask('wide')[..., 0], 4) < 1e-3)], 99.5)) * exposure
        shown = tone(lit, 1, (NIGHT_KNEE, NIGHT_CEILING), hottest)
        if light == 'night':
            flame = flame_mask(layout)
            shown = shown * (1 - flame) + np.clip(srgb(lit / (1 + lit.max(-1, keepdims=True) * SHOULDER)), 0, 1) * flame  # the flame alone may burn to white
    return shown, a, exposure


def develop(season, light, layout, facts):
    shown, a, exposure = shown_as(season, light, layout)
    im = Image.fromarray((shown * 255 + .5).astype(np.uint8))
    if light == 'moon':
        im = im.resize((round(im.width * MOON_SCALE), round(im.height * MOON_SCALE)), Image.LANCZOS)
    path = OUT / f'{season}.{light}.{layout}.avif'
    im.save(path, quality=AVIF_QUALITY, speed=4)
    at = sheet_middle(shown, layout) * 255
    saved = np.asarray(Image.open(path).convert('RGB'), float)
    if light == 'moon':
        saved = np.asarray(Image.fromarray(saved.astype(np.uint8)).resize(pixels(layout), Image.BILINEAR), float)
    garden, paper = a[..., 3] > .99, a[..., 5] > .99
    if light == 'night':
        paper &= blur(flame_mask(layout)[..., 0], 4) < 1e-3
    key = f'{season}.{light}.{layout}'
    facts[key] = {**facts.get(key, {}), 'size': im.size, 'bytes': path.stat().st_size, 'exposure': round(exposure, 4), 'garden_exposure': round(garden_exposure(season, 'day' if light == 'day' else 'night', exposure), 4),
                  'sheet_rgb': [round(float(v)) for v in at], 'site_rgb': [round(float(v)) for v in paper_target('day' if light == 'day' else 'night')],
                  'garden_white_share': round(float((saved[garden].min(-1) >= 250).mean()), 4), 'garden_median_rgb': [int(v) for v in np.median(saved[garden], 0)],
                  'shoji_paper_max': int(saved[paper].max()), 'shoji_paper_p999': int(np.percentile(saved[paper].max(-1), 99.9))}
    print(season, light, layout, facts[key], flush=True)


def check_lantern(season):
    """The lantern stands where the brief puts it on a desktop, and its foot and head show through the glass."""
    top, foot = place(LANTERN[0], 860, LANTERN[1]), place(LANTERN[0], 120, LANTERN[1])
    view = SITE['desktop']
    f = ((top - TARGET) @ RIGHT - view['left']) / (view['right'] - view['left'])
    seen = np.load(WORK / f'{season}.day.wide.npy')[..., 3]
    spots = {name: project(p, 'wide') for name, p in (('top', top), ('foot', foot))}
    print('lantern at', round(float(f), 3), 'of a desktop; outdoors', {n: round(float(seen[int(r), int(c)]), 2) for n, (c, r) in spots.items()},
          'v', {n: round(float((p - TARGET) @ UP)) for n, p in (('top', top), ('foot', foot))}, 'view top', round(view['top']))
    assert .62 <= f <= .72, 'the lantern is not at 62-72% of the desktop'


def crops(season):
    """What a desktop shows of the wide picture (desktop-*.png), and its garden at the picture's own size (garden-*.png)."""
    view = SITE['desktop']
    (left, top), (right, bottom) = (project(TARGET + RIGHT * u + UP * v, 'wide') for u, v in ((view['left'], view['top']), (view['right'], view['bottom'])))
    c, r = project(place(LANTERN[0], 500, LANTERN[1]), 'wide')
    for light in ('day', 'night'):
        im = Image.open(OUT / f'{season}.{light}.wide.avif').convert('RGB')
        im.crop((int(left), int(top), int(right), int(bottom))).save(WORK / f'desktop-{light}.png')
        im.crop((int(c) - 420, int(top), int(c) + 620, int(top) + 420)).save(WORK / f'garden-{light}.png')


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
    out.save(WORK / 'sheet.png')


def main():
    global OUT
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument('season', choices=SEASONS)
    args.add_argument('lights', nargs='?', default=','.join(LIGHTS))
    args.add_argument('--spp', type=int, default=512)
    args.add_argument('--retone', action='store_true')
    args.add_argument('--out', type=Path, default=OUT, help='where the avif go')
    args = args.parse_args()
    OUT = args.out.resolve()
    asked = args.lights.split(',')
    if set(asked) - set(LIGHTS):
        sys.exit(f'lights are {LIGHTS}')
    for d in (OUT, TMP):
        d.mkdir(parents=True, exist_ok=True)
    measures = WORK / 'measures.json'
    facts = json.loads(measures.read_text('utf8')) if measures.exists() else {}
    for layout in LAYOUTS:
        check_camera(layout)
    for light in (l for l in LIGHTS if l in asked):  # night before moon
        if not args.retone:
            room, garden, parts = scenes(args.season, light)
            for layout in LAYOUTS:
                t, cam = time.time(), camera(layout)
                seen = seen_through(parts, layout)
                a = np.dstack([trace(room, cam, args.spp) + trace(garden, cam, args.spp) * seen[..., :1], seen])
                np.save(WORK / f'{args.season}.{light}.{layout}.npy', a.astype(np.float16))
                facts[f'{args.season}.{light}.{layout}'] = {'seconds': round(time.time() - t, 1), 'spp': args.spp}
    for light in LIGHTS:  # every light that was ever traced, so moon never keeps an older night's exposure
        for layout in LAYOUTS:
            if (WORK / f'{args.season}.{light}.{layout}.npy').exists():
                develop(args.season, light, layout, facts)
    measures.write_text(json.dumps(facts, indent=1), 'utf8')
    contact_sheet(args.season)
    if all((WORK / f'{args.season}.{light}.wide.npy').exists() for light in ('day', 'night')):
        check_lantern(args.season)
        crops(args.season)


if __name__ == '__main__':
    main()
