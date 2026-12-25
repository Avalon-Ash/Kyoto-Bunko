"""The room behind the box, path traced ahead of time (docs/adr/0053, docs/plans/2026-12-25-shoin-room.md): a tsuke-shoin's desk, the low
window of little shoji with two leaves slid away, and a small garden in snow with a yukimi lantern.
    python scripts/bake-room.py <season> [day,night,moon] [--spp N] [--retone] [--out DIR]
Needs Mitsuba 3 (CUDA, an NVIDIA GPU), numpy, pillow and node. On an RTX 4070 all six pictures take about five minutes at the default
512 samples (the night's garden takes four times that). Mitsuba now and then dies of a CUDA illegal memory access: run it again.

The box and its shadow are not in the picture: the page draws them live over it (ADR 0051). Bake again when the site's numbers the
pictures are made of change: the camera, ROOM_REF (and so BASE_HALF, HOME_RISE, ROOM_HEAD, ROOM_ASPECT), SHOIN, ROOM, PAPER_Y, the box's
width, or the sheet's colour and fibre (theme.css --washi-*, public/); scripts/room-places.mjs reads them all. scripts/room-pictures.test.mjs
fails when the pictures no longer have ROOM_REF's pixels. What is only the room's (sizes, garden, light, the air) is named below; the
lantern and the candlestick are scripts/room/*.obj.
Writes src/studies/toji/plate/room/<season>.<day|night|moon>.<wide|tall>.avif, and to .shots/shoin/bake/ the linear light of each (npy,
before exposure), measures.json and sheet.png; nothing there is needed to start from. --retone rewrites the pictures from the npy without
tracing. night has the candle burning; moon is the same without flame or its light (the page cross-fades the two), so moon takes night's
exposure: bake night before (or with) moon.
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
GARDEN_SCALE = .071                       # the camera has no perspective: the garden is built as a model of itself, small enough that
gmm = lambda v: mm(v) * GARDEN_SCALE     # a whole lantern and the lower half of the fence show through the open window; real millimetres of the garden to plate units

WINDOW_Z = SHOIN['window']['z']
DESK_Y = PAPER_Y - float(mm(.6))         # the sheet lies on the desk, and is this thick
SILL_Y = DESK_Y + SHOIN['window']['sill']
GARDEN_Y = DESK_Y - float(gmm(640))      # the garden's ground

# The shoin's little shoji, four leaves sliding in two tracks on a low sill; sizes rough (no source). Post and head: the same.
LEAF, LEAF_DEEP = 450., 24.
STILE, RAIL, KUMIKO, KUMIKO_ACROSS, KUMIKO_UP = 24., 36., 6., 4, 150.  # across: cells a leaf; up: a cell's height
HEAD, HEAD_HIGH, POST = 1000., 40., 105.  # the head beam's underside over the desk, its height; the post beside the opening

# ---- light
SUN_ELEVATION, MOON_ELEVATION = 28., 50.  # degrees; their azimuth is ROOM.keyDir's, so the garden's shadows fall as the box's does
SUN_IRRADIANCE = (5.2, 4.3, 3.1)          # low and warm
DAY_SKY = (.2, .27, .42)                  # by day the garden's sky, radiance: cold, and against the sun it sets how deep the shadows are
MOON_IRRADIANCE = (.138, .186, .264)        # a cold grey: the snow is not to be the most coloured thing on the page (OKLCH chroma about .04)
NIGHT_SKY = (.0074, .0111, .0196)          # the garden's sky by night, radiance; as grey as the moon
CANDELA = 1.0e6                           # plate units: irradiance at d is CANDELA / d²
EMBER = (np.array((1., .56, .22)) * 12, 60.)  # the lantern's light: radiance, radius in real mm of the garden
NIGHT_GARDEN = 4                          # times the samples for the garden by night: its small lamp is the last thing to come clean

# ---- the air in the garden: the whole of it stands back from the room; screen px of a 1440x900 desktop are about plate units
SOFT_NEAR, SOFT_FAR = .3, .6              # sigma at the window and at the fence
SOFT_WOOD = 4.5                           # sigma of the wood behind the fence
HAZE_NEAR, HAZE_FAR, HAZE_WOOD = .04, .08, .25 # share of the air's own cold grey there
HAZE_TINT = np.array((.88, .98, 1.16)) * .55  # a mid grey: of the garden's own mean brightness, so darks lift and snow does not veil
FADE = .08                                # share of the colour the garden loses

# ---- picture
SHOULDER = .42                            # how hard the tone curve rolls the highlights off
GARDEN_WHITE = 247 / 255                  # by day the garden has its own exposure: all but its brightest 2% stay under this
NIGHT_SHOULDER = 135 / 255                # by night the curve bends from this display value: by the logarithm up to the flame itself, which is white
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


REACH = {}  # where on the picture's plane each mesh reaches: u from, u to, v from, v to (plate units from TARGET)


def add(parts, name, V, F, look, uv=None, smooth=False):
    path = TMP / f'{name}.ply'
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
    """A tsuke-shoin's window: a low sill on the board, four small shoji of which the right two are slid behind the left two, so
    SHOIN.window.open is nothing but air; the post right of it, the head beam and the small wall over it."""
    wood = principled((.13, .075, .04), roughness=.45, specular=.35)
    washi = thin((.86, .83, .76), .9)
    left, right = SHOIN['window']['open']
    half = float(mm(1400))
    boxes(parts, 'sill', [(-half, DESK_Y - float(mm(20)), WINDOW_Z - SHOIN['window']['deep'], half, SILL_Y, WINDOW_Z)], wood)
    leaf, stile, rail, bar, up, deep, post = (float(mm(v)) for v in (LEAF, STILE, RAIL, KUMIKO, KUMIKO_UP, LEAF_DEEP, POST))
    head, head_high = DESK_Y + float(mm(HEAD)), float(mm(HEAD_HIGH))

    def quad(name, x0, x1, y0, y1, z, look):
        add(parts, name, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [[0, 1, 2], [0, 2, 3]], look)

    def shoji(name, x0, track):
        x1, front = x0 + leaf, WINDOW_Z - float(mm(2)) - track * deep
        back, foot = front - deep * .92, SILL_Y + rail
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
    for name, (V, F) in load_obj(ROOT / 'scripts/room/shokudai.obj').items():
        add(parts, name, stand(V, (x, PAPER_Y, z), float(mm(1)) * candle_scale()), F, looks[name])


FOOT_RIM = 6.  # mm: the candlestick's foot is widest within this of the desk (it is chamfered underneath)


def candle_scale():
    """The model (mm, z up) is scaled until its foot is SHOIN.stand wide: the page leaves that circle of the sheet to it (scripts/room.test.mjs)."""
    foot = load_obj(ROOT / 'scripts/room/shokudai.obj')['dai'][0]
    return SHOIN['stand'] / float(mm(np.hypot(foot[foot[:, 2] < FOOT_RIM, 0], foot[foot[:, 2] < FOOT_RIM, 1]).max()))


def flame_size():
    """Half height: from the wax's top to ROOM.candle.at. Half width: ROOM.candle.flame is the half size the site casts its shadows with, their geometric mean."""
    wax_top = load_obj(ROOT / 'scripts/room/shokudai.obj')['rosoku'][0][:, 2].max() * candle_scale()
    hh = ROOM['candle']['at'][1] - PAPER_Y - float(mm(wax_top))
    assert hh > 0, 'the flame of ROOM.candle.at is under the wax of shokudai.obj at SHOIN.stand'
    return ROOM['candle']['flame'] ** 2 / hh, hh


def flame_radiance():
    """The brightest channel of the flame's own light (ROOM.candle.color's brightest is 1)."""
    hw, hh = flame_size()
    return CANDELA / (np.pi * hw * hh)


FLAME_BELLY, FLAME_DRAW, FLAME_SLIM = .7, 1.5, .8  # a flame is a drop: widest this far down from its tip, drawn to a point above (the power), and slimmer than the ellipse of its half sizes


def flame_light():
    hw, hh = flame_size()
    n, m = 24, 16
    t, p = np.meshgrid(np.linspace(0, np.pi, m + 1), np.arange(n) / n * 2 * np.pi, indexing='ij')
    up = (1 - np.cos(t)) / 2  # 0 at the tip, 1 at the foot
    wide = np.where(up > FLAME_BELLY, np.sqrt(np.clip(1 - ((up - FLAME_BELLY) / (1 - FLAME_BELLY)) ** 2, 0, 1)), (up / FLAME_BELLY) ** FLAME_DRAW) * hw * FLAME_SLIM
    V = np.stack([wide * np.cos(p), np.cos(t) * hh, wide * np.sin(p)], -1).reshape(-1, 3)
    q = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m) for j in range(n)]
    BL.write_ply(TMP / 'flame.ply', V + ROOM['candle']['at'], np.array([f for a, b, c, d in q for f in ((a, b, c), (a, c, d))]))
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
GARDEN_ENDS = (-14000, 16000)  # ground and fence along the window: past what the widest stage shows
def sill_v(u):
    """How high on the picture the sill's far edge lies at u."""
    y, z = SILL_Y, WINDOW_Z - SHOIN['window']['deep']
    x = (u - np.array((0, y - TARGET[1], z - TARGET[2])) @ RIGHT) / RIGHT[0]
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
    V, F = load_obj(ROOT / 'scripts/room/stones.obj')[name]
    V = (V - [*(V[:, :2].min(0) + V[:, :2].max(0)) / 2, 0]) * size
    P = stand(V, (0, -SUNK, 0), 1., turn)  # real mm, y up
    wide, deep, high = np.ptp(P[:, 0]), np.ptp(P[:, 2]), P[:, 1].max()
    W = gmm(P) + place(x, 0, z)
    Q, G, open_edges = edge_split(W, F, CREASE)
    assert not open_edges, f'{name} is not closed'
    q = edge_split(P, F, CREASE)[0]
    uv = np.stack([(q[:, 0] + .7 * q[:, 2]) / 1700, (q[:, 1] + .45 * q[:, 2]) / 1700], -1)
    add(parts, f'rock{i}', Q, G, speckled((.016, .02, .021), 3 + 5 * i, 1.7, roughness=.6, specular=.3), uv, True)
    snow_on(parts, f'rock{i}-snow', W, F, float(gmm(min(80, .2 * high))), snow, up=.45, over=.62)
    return wide, deep


def shrub(parts, name, x, z, wide, high, seed, leaf, snow):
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
    lie = BL.smooth(.3, .62, D[..., 1] + .2 * around(2.5, seed + 2))
    mesh('-snow', swell * (.95 + .17 * lie), snow)


def wood_behind(parts):
    """Behind the fence: one dark mass of evergreens rising away, soft patches of snow on it (air() throws it out of focus)."""
    x, z = np.meshgrid(np.linspace(*GARDEN_ENDS, 600), np.linspace(FENCE_Z - 1500, -24000, 420), indexing='ij')
    y = np.clip((FENCE_Z - 1500 - z) / 700, 0, 1) * (1200 - .22 * (z - FENCE_Z + 1500)) + 1500 * (noise(x / 1700, z / 1700, 71, 3) - .5) + 350 * (noise(x / 450, z / 450, 72, 2) - .5)
    lie = BL.smooth(.4, .8, noise(x / 600 + 3, z / 450 + 8, 73, 4))
    for name, lift, look in (('wood', 0, diffuse((.035, .055, .045))), ('wood-snow', 220 * lie - 120, diffuse((.34, .37, .4)))):
        P = place(x, y + lift, z)
        surface(parts, name, P[..., 0], P[..., 2], P[..., 1], look)


def winter(parts):
    snow = principled((.82, .84, .88), roughness=.75, specular=.2)
    leaf = diffuse((.028, .05, .032))
    lx, lz = LANTERN

    # snow on the ground: long soft swells, a hollow and a drift round every foot
    x, z = np.meshgrid(np.linspace(*GARDEN_ENDS, 900), np.linspace(-32000, -300, 1000), indexing='ij')
    y = 100 * (noise(x / 800 + 5, z / 800 + 3, 21, 3) - .5) + 10 * (noise(x / 140, z / 140, 22) - .5)
    feet = [(r[1], r[2], *rock(parts, i, *r, snow)) for i, r in enumerate(ROCKS)]
    for sx, sz, wide, deep in feet + [(lx, lz, 520, 520)]:
        d = np.hypot((x - sx) / (wide / 2), (z - sz) / (deep / 2))
        y = y + 85 * np.exp(-((d - 1.2) / .42) ** 2) - 12 * np.exp(-((d - .8) / .2) ** 2)
    P = place(x, y, z)
    surface(parts, 'ground', P[..., 0], P[..., 2], P[..., 1], snow)

    # the yukimi lantern, granite, snow on its roof, its ledge and its jewel
    at, unit = place(lx, -12, lz), float(gmm(1))
    granite = speckled((.13, .12, .105), 61, .9)
    model = {name: (stand(V, at, unit, LANTERN_TURN), F) for name, (V, F) in load_obj(ROOT / 'scripts/room/lantern.obj').items()}
    for name, (V, F) in model.items():
        uv = np.stack([(V[:, 0] + .7 * V[:, 2]) / gmm(400), (V[:, 1] + .3 * V[:, 2]) / gmm(400)], -1)
        add(parts, name, V, F, granite, uv)
    for name, thick in (('kasa', 72), ('chudai', 20), ('hoju', 18)):
        snow_on(parts, name + '-snow', *model[name], float(gmm(thick)), snow, up=.3, over=.0 if name == 'kasa' else .6)
    composed(parts)

    # kenninji-gaki: split canes, each its own shade and height; four rails; snow along the top, deep and thin
    bamboos = [principled(c, roughness=.5, specular=.3) for c in ((.23, .17, .08), (.17, .12, .055), (.12, .09, .045), (.2, .17, .10), (.09, .065, .032))]
    R = np.random.default_rng(7)
    t = np.linspace(.08, np.pi - .08, 6)
    canes = [([], []) for _ in bamboos]
    for i in range((GARDEN_ENDS[1] - GARDEN_ENDS[0]) // 43):
        V, F = canes[R.choice(len(bamboos), p=(.3, .28, .17, .17, .08))]
        k, cx, top = len(V), GARDEN_ENDS[0] + i * 43, 1360 + R.uniform(-15, 45)
        for h in (-60, top):
            V += list(place(cx + 19 * np.cos(t), h, FENCE_Z + 16 * np.sin(t)))
        F += [[k + j, k + j + 1, k + 7 + j] for j in range(5)] + [[k + j, k + 7 + j, k + 6 + j] for j in range(5)]
    for i, ((V, F), look) in enumerate(zip(canes, bamboos)):
        add(parts, f'canes{i}', V, F, look)

    def pole(name, height, radius, out, look):
        xs, q = np.meshgrid(np.linspace(*GARDEN_ENDS, 3), np.linspace(-.3, np.pi + .3, 9), indexing='ij')
        P = place(xs, height + radius * np.cos(q - np.pi / 2), FENCE_Z + out + radius * np.sin(q))
        surface(parts, name, P[..., 0], P[..., 2], P[..., 1], look)

    rails = (150, 450, 840, 1230)  # intervals from the ground 150, 300, 390, 390, then 150 to the top
    for i, h in enumerate(rails):
        pole(f'rail{i}', h, 36, 22, bamboos[2])
    pole('tamabuchi', 1415, 60, 20, bamboos[4])
    xs, q = np.meshgrid(np.linspace(*GARDEN_ENDS, 1800), np.linspace(0, np.pi, 10), indexing='ij')
    lie = 15 + 190 * np.clip(noise(xs / 420, q * .3 + 2, 31) - .2, 0, 1)
    P = place(xs, 1455 + lie * np.sin(q), FENCE_Z + 20 + 78 * np.cos(q))
    surface(parts, 'fence-snow', P[..., 0], P[..., 2], P[..., 1], snow)

    for i, (sx, sz, wide, high) in enumerate(SHRUBS):
        shrub(parts, f'bush{i}', sx, sz, wide, high, 100 + i, leaf, snow)
    wood_behind(parts)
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
    air_light = {'all-round': {'type': 'constant', 'radiance': rgb(DAY_SKY if time_of == 'day' else NIGHT_SKY)}}
    if time_of == 'night':
        air_light['ember'] = lamps['ember']
    return mi.load_dict({'type': 'scene', **lamps, **parts}), mi.load_dict({'type': 'scene', 'sky': sky, **air_light, **garden}), (parts, garden)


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


def tone(c, exposure, white=None):
    """Linear light to what the browser shows, the same for every pixel: highlights rolled off by the brightest channel (hue kept), then sRGB.
    white (exposed, linear): the brightest light there is, by night the flame's. Above NIGHT_SHOULDER the curve then climbs by the
    logarithm and reaches white only there, so what is lit from close by keeps its fall-off instead of clipping."""
    c = np.maximum(c * exposure, 0)
    bright = c.max(-1, keepdims=True)
    c = c / (1 + bright * SHOULDER)
    peak = np.maximum(c.max(-1, keepdims=True), 1e-9)
    held = np.minimum(peak, 1)
    if white:
        knee = float(unsrgb(np.array(NIGHT_SHOULDER)))
        start = knee / (1 - knee * SHOULDER)  # the exposed light that shows as the knee
        climb = np.log(np.maximum(bright, start) / start) / np.log(white / start)
        held = np.where(peak > knee, knee + (1 - knee) * np.minimum(climb, 1), peak)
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
    """The garden set back: softer, paler, colder and less coloured than the room, more so the farther it is, the wood behind the fence
    most. `a`: linear rgb, share outdoors, depth (real mm beyond the window), paper. mean: the garden's mean brightness, the wide
    picture's for both layouts, so they agree."""
    c, share, depth = a[..., :3], a[..., 3:4], a[..., 4:5] / np.maximum(a[..., 3:4], 1e-3)
    texel = SITE['ref'][layout]['texel']
    fence = -FENCE_Z
    reach = np.clip(depth / fence, 0, 1)
    soft = lambda weight, sigma: blur(c * weight, sigma * texel) / np.maximum(blur(weight, sigma * texel), 1e-4)
    near = soft(share, SOFT_NEAR)
    out = near + (soft(share, SOFT_FAR) - near) * reach
    wood = share * np.clip((depth - fence - 300) / 600, 0, 1)
    behind = blur(wood / np.maximum(share, 1e-3), 1.5 * texel)  # eased, so the fence's edge is not cut out of it
    out = out * (1 - behind) + soft(wood, SOFT_WOOD) * behind
    haze = HAZE_NEAR + (HAZE_FAR - HAZE_NEAR) * reach + (HAZE_WOOD - HAZE_FAR) * behind
    out = out + ((out @ LUMA)[..., None] - out) * FADE
    out = out * (1 - haze) + HAZE_TINT * mean * haze
    return c * (1 - share) + out * share


def garden_exposure(season, time_of, exposure):
    """By day the garden is exposed on its own, so its snow keeps its form; by night the room's exposure."""
    if time_of != 'day':
        return exposure
    a = np.load(WORK / f'{season}.{time_of}.wide.npy').astype(np.float32)
    bright = np.percentile(a[..., :3].max(-1)[a[..., 3] > .99], 98)
    y = ((GARDEN_WHITE + .055) / 1.055) ** 2.4
    return float(min(exposure, y / (1 - y * SHOULDER) / bright))


def shown_as(season, light, layout):
    a = np.load(WORK / f'{season}.{light}.{layout}.npy').astype(np.float32)
    time_of = 'day' if light == 'day' else 'night'
    exposure = exposure_for(season, time_of)
    share = a[..., 3:4]
    w = np.load(WORK / f'{season}.{light}.wide.npy').astype(np.float32)
    linear = air(a, layout, (w[..., :3] @ LUMA)[w[..., 3] > .99].mean())
    lit = linear * (exposure + (garden_exposure(season, time_of, exposure) - exposure) * share)
    shown = tone(lit, 1, None if time_of == 'day' else flame_radiance() * exposure)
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
    paper &= a[..., :3].max(-1) < flame_radiance() / 2  # the flame stands in front of the shoji
    key = f'{season}.{light}.{layout}'
    facts[key] = {**facts.get(key, {}), 'size': im.size, 'bytes': path.stat().st_size, 'exposure': round(exposure, 4), 'garden_exposure': round(garden_exposure(season, 'day' if light == 'day' else 'night', exposure), 4),
                  'sheet_rgb': [round(float(v)) for v in at], 'site_rgb': [round(float(v)) for v in paper_target('day' if light == 'day' else 'night')],
                  'garden_white_share': round(float((saved[garden].min(-1) >= 250).mean()), 4), 'garden_median_rgb': [int(v) for v in np.median(saved[garden], 0)],
                  'shoji_paper_max': int(saved[paper].max()), 'shoji_paper_p999': int(np.percentile(saved[paper].max(-1), 99.9))}
    print(season, light, layout, facts[key], flush=True)


def crops(season):
    """What a desktop shows of the wide picture (desktop-*.png), and its garden at the picture's own size (garden-*.png)."""
    view = SITE['desktop']
    (left, top), (right, bottom) = (project(TARGET + RIGHT * u + UP * v, 'wide') for u, v in ((view['left'], view['top']), (view['right'], view['bottom'])))
    c, r = project(place(LANTERN[0], 500, LANTERN[1]), 'wide')  # the garden crop is round the lantern
    for light in ('day', 'night'):
        im = Image.open(OUT / f'{season}.{light}.wide.avif').convert('RGB')
        im.crop((int(left), int(top), int(right), int(bottom))).save(WORK / f'desktop-{light}.png')
        im.crop((int(c) - 420, int(top), int(c) + 620, int(top) + 440)).save(WORK / f'garden-{light}.png')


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
                indoor = trace(room, cam, args.spp) * (1 - seen[..., :1])  # the garden has its own sky and lamps
                out_there = trace(garden, cam, args.spp) if light == 'day' else trace(garden, cam, args.spp * NIGHT_GARDEN, per=256)
                a = np.dstack([indoor + out_there * seen[..., :1], seen])
                np.save(WORK / f'{args.season}.{light}.{layout}.npy', a.astype(np.float16))
                facts[f'{args.season}.{light}.{layout}'] = {'seconds': round(time.time() - t, 1), 'spp': args.spp}
    for light in LIGHTS:  # every light that was ever traced, so moon never keeps an older night's exposure
        for layout in LAYOUTS:
            if (WORK / f'{args.season}.{light}.{layout}.npy').exists():
                develop(args.season, light, layout, facts)
    measures.write_text(json.dumps(facts, indent=1), 'utf8')
    contact_sheet(args.season)
    if all((WORK / f'{args.season}.{light}.wide.npy').exists() for light in ('day', 'night')):
        crops(args.season)


if __name__ == '__main__':
    main()
