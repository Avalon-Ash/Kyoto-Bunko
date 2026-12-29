"""The room behind the box, path traced ahead of time (docs/adr/0053, docs/plans/2026-12-28-room-rebake.md): a tsuke-shoin's desk, the low
window of little shoji with two leaves slid away, and a small garden with a yukimi lantern.
    python scripts/bake-room.py <season> [day|night|moon|<light>.<slot>,...] [--spp N] [--retone] [--resume] [--out DIR]
    python scripts/bake-room.py --bare [--out DIR]
Needs Mitsuba 3 (CUDA, an NVIDIA GPU), numpy, pillow and node. Run one Mitsuba process at a time (12 GB VRAM). Mitsuba now and then dies
of a CUDA illegal memory access: run it again, with --resume to keep what was traced.

The box and its shadow are not in the picture: the page draws them live over it (ADR 0051). The room is one closed scene of the site's own
sizes. Its light comes from things that stand in it: a high shoji on the left wall, placed so that what it sends to the box comes from
ROOM.keyDir; the open window and the shoji beside it, with the garden, its sky and Kyoto's sun or moon for the shot's slot (ROOM.facing and
room-sky.js); by night the flame. The study is upstairs and the garden stands a storey under it, all in one size. The page's camera has no
perspective, so what the window shows is the same garden as one sees it who sits at the desk (Seated): it is traced from there with the lamps
that are outdoors, and the two are added once, by one mask. The flame is not in the picture either: it burns in a layer of its own over it
(scripts/bake-flame.py), whose light is here.

Bake again when the site's numbers the pictures are made of change (scripts/room-places.mjs gathers them and their digest, which this
writes beside the pictures in manifest.json; scripts/room-pictures.test.mjs fails when they differ). What is only the room's is named
below, what a season changes is in SEASONS; the stones, lantern and candlestick are scripts/room/*.obj.
Writes src/studies/toji/plate/room/<season>.<day|night|moon>.<slot>.<wide|tall>.avif and manifest.json, and to .shots/shoin/bake/ the
linear light of each (npy), measures.json, <season>-sheet.png and crops. --retone rewrites the pictures from the npy without tracing.
--bare writes light-free indoor data shared by all seasons and times (bare.albedo.<wide|tall>.avif, bare.plane.<wide|tall>.png, bare.relief.<wide|tall>.avif, bare.json).
night has the candle burning; moon is the same slot without flame or its light (the page cross-fades the two), so it takes that slot's
night exposure and garden, and asking for night.<slot> (or night) bakes both.
"""
import argparse, functools, hashlib, importlib.util, json, math, os, subprocess, sys, time, zlib
from pathlib import Path

sys.dont_write_bytecode = True
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location('bake_light', ROOT / 'scripts/bake-light.py')  # its helpers only; also picks the CUDA variant
BL = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(BL)
import drjit as dr
import mitsuba as mi

SITE = json.loads(subprocess.run(['node', str(ROOT / 'scripts/room-places.mjs')], capture_output=True, text=True, encoding='utf8', check=True).stdout)
ROOM, SHOIN, PAPER_Y = SITE['room'], SITE['shoin'], SITE['paperY']
SLOTS, STEADY = SITE['slots'], SITE['steady']
OUT = ROOT / 'src/studies/toji/plate/room'
WORK = ROOT / '.shots/shoin/bake'
TMP = WORK / 'tmp'
LIGHTS, LAYOUTS = ('day', 'night', 'moon'), ('wide', 'tall')
ALL_SHOTS = [(light, slot) for light in LIGHTS for slot in SLOTS['day' if light == 'day' else 'night']]

# ---- sizes (real millimetres; sources in .shots/shoin/ref/dimensions.md)
MM = SITE['lidMm'] / SITE['lidWidth']     # millimetres a plate unit
mm = lambda v: np.asarray(v, float) / MM  # real millimetres to plate units

WINDOW_Z = SHOIN['window']['z']
DESK_Y = PAPER_Y - float(mm(.6))         # the sheet lies on the desk, and is this thick
SILL_Y = PAPER_Y + SHOIN['window']['sill']  # over the desk as the page reckons it (backdrop.js openingOnStage): the paper's plane
DESK_HALF = float(mm(1400))              # half the board, and how far it comes toward the viewer

# The shoin's little shoji, four leaves sliding in two tracks on a low sill; sizes rough (no source). Post and head: the same.
LEAF = (SHOIN['window']['open'][1] - SHOIN['window']['open'][0]) / 2 * MM  # mm: two leaves are slid away
LEAF_SHY, LEAF_THICK = 2., .92           # mm the front track stands back from the sill's edge; a leaf's thickness in its track
LEAF_DEEP = (SHOIN['window']['deep'] * MM - LEAF_SHY) / (1 + LEAF_THICK)  # mm a track: both fit on the sill, so no light slips under a leaf
LEAF_LAP = 14.                           # mm of a leaf that shows past the one it stands behind
EDGE, POST_EDGE = 2.4, .1                # mm planed off the long edges of the shoji's frame; the post's, a share of its width
STILE, RAIL, KUMIKO, KUMIKO_ACROSS, KUMIKO_UP = 24., 36., 6., 4, 150.  # across: cells a leaf; up: a cell's height
HEAD, HEAD_HIGH, POST = 1000., 40., 105.  # the head beam's underside over the desk, its height; the post beside the opening

# The rest of the room, mm from the middle of the lid (x, z) and over the desk (y): no picture shows it, but the light goes round in it. Rough,
# as a room of eight mats is (no source); the left wall is as near as the widest picture lets it be.
WALL_LEFT, WALL_RIGHT, WALL_BACK, FLOOR, CEILING = -900., 2550., 3300., -300., 2500.
EAVE_OUT, EAVE_HIGH = 900., 2100.
STOREY = 3240.                           # mm from the garden's ground up to the mats: the study is upstairs (the user's choice of 2026-12-28); a storey, no source
GARDEN_DROP = STOREY - FLOOR             # mm the garden's ground lies below the desk
# The roof over the study, by which the house shades the garden when the sun or the moon is behind it: a ridge 2 ken behind the window, over the
# middle of the house, and tiles that rise 4.5 sun a shaku (rough, no source).
RIDGE_BACK, ROOF_RISE = 3600., .45
# What light does on them: shoji paper throws back 30 to 50 % and lets some 50 % through; sand plaster throws back 20 to 40 %, new mats 50 to 60 %,
# cedar boards 25 to 35 %, pale fusuma paper 40 to 70 % (docs/agent-runs/2026-12-26-gold-sketch.md, sources). Used: .40 and .50, .28, .50, .30, .55.
PAPER_BACK, PAPER_THROUGH, PAPER_TINT = .40, .50, np.array((1.035, 1., .915))
KEY_LEAVES, KEY_WIDE, KEY_HIGH, KEY_CELLS = 2, 800., 1300., (4, 5)  # the high shoji on the left wall: its leaves, a leaf's paper, its cells across and up

# ---- light (what a season changes is in SEASONS)
CANDELA = 1.0e6                           # plate units: irradiance at d is CANDELA / d², in the brightest channel
NIGHT_GARDEN = 4                          # times the samples for the garden by night: its small lamp is the last thing to come clean

# ---- the air in the garden: what is farther is softer and takes on the colour of the lit air; screen px of a 1440x900 desktop are about plate units
SOFT_NEAR, SOFT_FAR = .3, .6              # sigma at the window and at the fence
SOFT_WOOD = 4.5                           # sigma of the wood behind the fence
HAZE_NEAR, HAZE_FAR, HAZE_WOOD = .02, .04, .09  # share of the air's own light there
AIR_LIGHT = .55                           # how bright the lit air is against all that sky and sun could give it

# ---- picture
SHOULDER = .42                            # the curve is x / (1 + SHOULDER x) up to its bend
CURVE = {'day': (1.1, 14.), 'night': (.27, 8.)}  # exposed light where the curve leaves that for its logarithm, and where it reaches white. By night it leaves early,
# so a wall by the candle stands well over one across the room; the flame is far past white, as it is to an eye (measured: docs/plans/2026-12-28-shoin-light-and-materials.md)
KEEP_HUE = .35                            # the share of the light shown by its brightest channel, hue kept; the rest goes channel by channel, so what is very bright pales
GLARE = {'day': .02, 'night': .01}        # the share of all light that strays in the eye or the lens
PAPER_ALBEDO = .85                        # the sheet throws back this much of its colour as the page shows it (exposure makes up the rest)
AVIF_QUALITY = 76
KEEP_FIBRES = {'enable-cdef': '0', 'enable-restoration': '0'}  # the coder's two smoothing filters, which take the paper's fibres and the grain for noise
FIREFLY = 2.                              # a pass may be this many times the passes' median at a pixel: rare paths come out as bright specks
MASK_SAMPLES = 3                          # rays a pixel side for the garden's share of it
MOON_SCALE = .5                           # moon is saved at this share of the pixels: it is only cross-faded under night
CAMERA_BACK, CAMERA_FAR = 2200., 14000.  # the whole film stands in the room, over the desk (closed_room)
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
    return mi.load_dict(camera_film(layout))


def camera_film(layout, crop={}):
    """crop: hdrfilm's own names for a part of the picture."""
    (w, h), ref = pixels(layout), SITE['ref'][layout]
    # Mitsuba's orthographic film spans ±1 across and ±h/w up: scale each so the frame is exactly ref's.
    to_world = mi.ScalarTransform4f().look_at(origin=list(map(float, middle(layout) - VIEW * CAMERA_BACK)), target=list(map(float, middle(layout))), up=[0, 1, 0]).scale([ref['w'] / 2, ref['h'] / 2 * w / h, 1])
    return {'type': 'orthographic', 'near_clip': 1., 'far_clip': CAMERA_FAR, 'to_world': to_world, 'film': {'type': 'hdrfilm', 'width': w, 'height': h, 'rfilter': {'type': 'box'}, **crop}}  # box: a pixel is its area, as the mask counts it


def check_camera(layout):
    """The camera and project() agree: the ray through a point's pixel passes through the point."""
    cam, (w, h) = camera(layout), pixels(layout)
    for p in ([*SHOIN['sheet']['at']], ROOM['candle']['at']):
        p = np.array(p if len(p) == 3 else [p[0], PAPER_Y, p[1]], float)
        c, r = project(p, layout)
        ray, _ = cam.sample_ray(0, 0, mi.Point2f(float(c / w), float(r / h)), mi.Point2f(0, 0))
        o, d = np.array(ray.o).ravel(), np.array(ray.d).ravel()
        assert np.linalg.norm(np.cross(p - o, d)) < 1, (layout, p, 'camera and project() disagree')
    # The film stands in the room, over the desk, and what it sees of the window's wall ends before the wall on the left.
    ref, wall = SITE['ref'][layout], np.array((float(mm(WALL_LEFT)), DESK_Y, 0))
    for i, j in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
        at = middle(layout) - VIEW * CAMERA_BACK + RIGHT * i * ref['w'] / 2 + UP * j * ref['h'] / 2
        assert wall[0] < at[0] < float(mm(WALL_RIGHT)) and DESK_Y < at[1] < DESK_Y + float(mm(CEILING)) and WINDOW_Z < at[2] < float(mm(WALL_BACK)), (layout, at, 'the film leaves the room')
        assert (at + VIEW * (WINDOW_Z - at[2]) / VIEW[2])[0] > wall[0], (layout, 'the left wall shows')


# The page's camera has no perspective, so of a garden of real size it would show a patch of ground as wide as the window. The room is drawn by it,
# and what is outside is what one sees who sits at the desk: every pixel of the window looks on from there.
SEAT_UP = 450.                            # mm from the middle of the lid up to that eye, on the way to the page's own: 0.8 m over the mats, as one kneels
SEAT = TARGET - VIEW * float(mm(SEAT_UP)) / -VIEW[1]


def on_window_at(u, v):
    """The point of the window's plane that the page's camera shows at u, v from TARGET (plate units)."""
    p = TARGET + u * RIGHT + v * UP
    return p + VIEW * (WINDOW_Z - p[2]) / VIEW[2]


def on_window(layout):
    """Where the page's picture meets the window's plane: its top left corner, and its way across and down."""
    ref = SITE['ref'][layout]
    left, top = -ref['w'] / 2, ref['y'] + ref['h'] / 2
    corner = on_window_at(left, top)
    return corner, on_window_at(-left, top) - corner, on_window_at(left, top - ref['h']) - corner


def through_window(points):
    """Where on the window's plane the seated eye sees points of the garden; project() takes it on to the picture."""
    way = np.asarray(points, float) - SEAT
    return SEAT + way * ((WINDOW_Z - SEAT[2]) / way[..., 2])[..., None]


class Seated(mi.Sensor):
    """What the seated eye sees past the window's plane, in the pixels where the page's picture has it. layout: 'wide' or 'tall'."""

    def __init__(self, props):
        super().__init__(props)
        self.eye, *self.window = (mi.Point3f(*map(float, v)) for v in (SEAT, *on_window(props['layout'])))

    def sample_ray(self, time, wavelength_sample, at, lens, active=True):
        corner, across, down = self.window
        start = corner + across * at.x + down * at.y  # on the window, so the house it is in does not stand before it
        return mi.Ray3f(start, mi.Vector3f(dr.normalize(start - self.eye)), time, mi.Color0f()), mi.Color3f(1)

    def sample_ray_differential(self, time, wavelength_sample, at, lens, active=True):
        ray, weight = self.sample_ray(time, wavelength_sample, at, lens, active)
        return mi.RayDifferential3f(ray), weight

    def bbox(self):
        return mi.BoundingBox3f()


mi.register_sensor('seated', Seated)


def seated(layout):
    return mi.load_dict({'type': 'seated', 'layout': layout, 'film': camera_film(layout)['film']})


# ---- meshes
rgb = lambda c: {'type': 'rgb', 'value': [float(v) for v in c]}
two = lambda b: {'type': 'twosided', 'b': b}
picture = lambda a, wrap='clamp': {'type': 'bitmap', 'bitmap': mi.Bitmap(np.clip(a, 0, .98).astype(np.float32)), 'raw': True, 'wrap_mode': wrap}
field = lambda a, wrap='clamp': {'type': 'bitmap', 'bitmap': mi.Bitmap(a[..., None].astype(np.float32)), 'raw': True, 'wrap_mode': wrap}  # one channel of numbers, not a colour
principled = lambda color, **k: two({'type': 'principled', 'base_color': rgb(color), **k})
diffuse = lambda color: two({'type': 'diffuse', 'reflectance': rgb(color)})
thin = lambda color, through: {'type': 'principledthin', 'base_color': rgb(color), 'roughness': .9, 'diff_trans': through, 'spec_trans': 0., 'eta': 1.3}


def add(parts, name, V, F, look, uv=None, smooth=False):
    path = TMP / f'{name}.ply'
    TMP.mkdir(parents=True, exist_ok=True)
    BL.write_ply(path, np.asarray(V, float), np.asarray(F), uv)
    parts[name] = {'type': 'ply', 'filename': str(path), 'face_normals': not smooth, 'b': look}


def timber(parts, name, items, look, edge):
    """Sticks of wood, items: (x0, y0, z0, x1, y1, z1), each longer along x or y than along z. The grain runs along the longest side, and
    each gets a strip of its own round its section. edge: plate units planed off the two long edges toward the room (面取り)."""
    V, F, UV, cuts = [], [], [], []
    gap, width, height = 4. / MM, 0., 0.  # room for filtering between strips
    for item in items:
        lo, hi = np.array(item[:3], float), np.array(item[3:], float)
        along = int(np.argmax(hi - lo)); across = 1 - along
        assert along in (0, 1), f'{name}: timber must be longest along x or y, got {hi - lo}'
        a0, a1, z0, z1 = lo[across], hi[across], lo[2], hi[2]
        section = np.array([(a0, z0), (a0, z1 - edge), (a0 + edge, z1), (a1 - edge, z1), (a1, z1 - edge), (a1, z0)])
        length = hi[along] - lo[along]
        cut = np.array([gap, height + gap])
        width = max(width, length + 2 * gap)

        def corner(end, k):
            p = np.zeros(3); p[along], p[across], p[2] = end, *section[k % 6]
            return p

        round_ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(section, -1, 0) - section, axis=1))])
        # Hands and cloths reach the arrises first, but seldom reach the joints.
        arris = (round_[[1, 3]] + round_[[2, 4]]) / 2 + cut[1]  # midpoints of the two bevels
        cuts.append((cut[0] * MM, length * MM, arris * MM, edge * MM))
        height += round_[-1] + 2 * gap
        faces = [([corner(e, k + d) for e, d in ((lo[along], 0), (hi[along], 0), (hi[along], 1), (lo[along], 1))],
                  [(e, round_[k + d]) for e, d in ((0, 0), (hi[along] - lo[along], 0), (hi[along] - lo[along], 1), (0, 1))]) for k in range(6)]
        faces += [([corner(e, k) for k in range(6)], section - section[0]) for e in (lo[along], hi[along])]
        for P, at in faces:
            P, tri = np.array(P), np.array([[0, k, k + 1] for k in range(1, len(P) - 1)])
            if np.cross(P[1] - P[0], P[2] - P[0]) @ (P.mean(0) - (lo + hi) / 2) < 0:
                tri = tri[:, ::-1]
            F += list(tri + len(V)); V += list(P); UV += list(np.array(at) + cut)
    size = np.array((width, height)) * MM
    if callable(look):  # the distant lattice has a plain diffuse finish
        look = look(size, cuts, zlib.crc32(name.encode()))
    add(parts, name, V, F, look, np.array(UV) * MM / size)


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
def clouds(R, size, texels, along, across):
    """One scale of mottling, in mm. Enlarge a lattice to keep the cost down on the desk."""
    grid = np.maximum(np.ceil(np.array(size) / (along, across)).astype(int), 2)
    return np.asarray(Image.fromarray(R.standard_normal(tuple(grid[::-1]), dtype=np.float32)).resize(texels, Image.Resampling.BICUBIC))


def rubbed(x, z, size, cuts):
    """Reach of sleeves, cloths and hands on the unrolled timber, and which cut takes a repair. Distances in mm."""
    if cuts is None:
        sheet = SHOIN['sheet']
        across, reach = np.array(sheet['half']) * MM
        middle = size[0] / 2 + sheet['at'][0] * MM
        near = (sheet['at'][1] - WINDOW_Z) * MM + reach
        # Elbows wide, wrists closer together. The writing hand travels farther across the board.
        dx = np.abs(x - middle) - across - .37 * (z - near)
        return np.exp(-(dx / (across * np.where(x > middle, .86, .61))) ** 2 - ((z - near) / reach) ** 2), None
    touch = np.zeros((len(z), x.size), np.float32)
    repair = None
    for member, cut in cuts:
        start, length, pair, bevel = cut
        width = min(2.5 * bevel, 10.)
        u = x - start
        ends = BL.smooth(0., 35., np.minimum(u, length - u))  # sheltered joints
        for edge in pair:
            rows = np.abs(z[:, 0] - edge) < 3 * width
            touch[rows] = np.maximum(touch[rows], np.exp(-((z[rows] - edge) / width) ** 2) * ends)
        if member == 'sill':
            # Runners plane the top smooth. The front lip wears through in the opening.
            rows = (z[:, 0] > pair[1] - 2 * width) & (z[:, 0] < pair[1] + SHOIN['window']['deep'] * MM)
            touch[rows] += 1.15 * ends * BL.smooth(-2 * width, 0., z[rows] - pair[1])
        elif member in ('rail', 'spliced'):
            if member == 'spliced':
                repair = cut
            # A cloth wraps over the rail, less often down to its sheltered foot.
            rows = (z[:, 0] >= pair[0]) & (z[:, 0] < pair[1] + width)
            touch[rows] += .64 * ends * BL.smooth(pair[0], pair[1], z[rows])
        elif member in ('upright', 'grip'):
            # Wiping the sill takes colour out of the end grain and up the first few inches of the stiles.
            rows = (z[:, 0] > pair[0] - width) & (z[:, 0] < pair[1] + width)
            touch[rows] += 1.75 * np.exp(-(u / 62) ** 2)
            if member == 'grip':
                touch[rows] += 1.6 * np.exp(-((u - 205) / 101) ** 2 - ((z[rows] - pair[1]) / 13) ** 2)
    return touch, repair


def desk_stains(x, z, pores, wear):
    """Ink taken up along the grain and the broken footprint of a cup. Centres in mm from mid-board and sill."""
    ink = np.zeros_like(pores)
    for cx, cz, rx, rz in ((-499, 396, 34, 19), (-474, 407, 20, 9), (-452, 391, 6, 5), (-518, 365, 9, 6)):
        rows = np.abs(z[:, 0] - cz) < 2 * rz
        d = ((x - cx) / rx) ** 2 + ((z[rows] - cz) / rz) ** 2
        ink[rows] = np.maximum(ink[rows], BL.smooth(1.6, .12, d + .4 * wear[rows] + .31 * pores[rows]))
    # Only one side of the foot was wet. The rim wicked into the softer grain.
    cx, cz, radius = -454, 139, 34
    rows = np.abs(z[:, 0] - cz) < 1.5 * radius
    rim = np.hypot(x - cx, z[rows] - cz) - radius
    wet = BL.smooth(-.55, .53, (z[rows] - cz + .42 * (x - cx)) / radius + .47 * wear[rows])
    ink[rows] += .67 * np.exp(-((rim + .67 * pores[rows]) / (1.6 + 1.2 * wet)) ** 2) * wet
    return ink


def splice(x, z, rail):
    """A fitted strip let into the foot of the rail beside the opening. Distances to the chisel cuts in mm."""
    start, length, pair, bevel = rail
    u, v = x - start - .35 * length, z - pair[0]
    d = np.maximum(np.abs(u - .22 * v) - 42., np.abs(v - 6.) - (6. + bevel))
    return BL.smooth(.45, -.45, d), np.exp(-(d / .68) ** 2)


def bruises(x, z, rail, pores):
    """Old knocks along the exposed lip of the repaired rail. Positions, half-lengths and widths in mm."""
    start, length, pair, bevel = rail
    u, v = x - start, z - pair[1]
    depth = np.zeros_like(pores)
    rows = np.abs(v[:, 0]) < 6 * bevel
    # Fibres split away in splinters. The outer shoulders have been rubbed smooth since.
    for at, reach, width in ((73, 19, 6), (94, 6, 3), (length - 84, 30, 5), (length - 98, 12, 8)):
        along = (u - at) / reach
        across = (v[rows] + bevel + along * 1.4 + .56 * pores[rows]) / width
        chip = BL.smooth(1., .12, along ** 2 + np.abs(across))
        depth[rows] = np.maximum(depth[rows], chip)
    return depth


def scuffs(R, size, texels):
    """Shallow cuts across the grain, in small groups where a hard foot has dragged."""
    marks = Image.new('L', texels)
    draw = ImageDraw.Draw(marks)
    scale = np.array(texels) / size
    for _ in range(round(np.prod(size) / 14000)):  # a few passes on a hand's breadth of board
        centre, angle = R.uniform(0, size), R.uniform(0, np.pi)
        along = np.array([np.cos(angle), np.sin(angle)])
        for _ in range(R.integers(1, 5)):
            a = centre + R.normal(0, 3, 2)
            b = a + along * R.uniform(4, 42) + R.normal(0, .7, 2)
            draw.line([tuple(a * scale), tuple(b * scale)], fill=int(R.uniform(50, 255)))
    return np.asarray(marks, np.float32) / 255


def sawn(color, size, texels, seed, pith, ring, depth, relief, mottle=.9, wander=1., cuts=None):
    """A sawn face, u along the grain. size, pith (across and under the face), ring spacing and raised late wood (relief) in mm.
    The desk has a wiped film over the fibres. The cut pieces at the window have only the polish of use.
    Wear, stain and finish are estimates by eye. Keep their maps in register so a scar breaks up the reflection as well."""
    R = np.random.default_rng(seed)
    x, z = [(np.arange(n, dtype=float) + .5) * length / n for n, length in zip(texels, size)]
    x, z = x[None, :], z[:, None]
    heart = pith[0] + 40 * wander * (noise(x / 600, 0 * x, seed, 2) - .5)
    under = pith[1] + TAPER * (x - size[0] / 2) + 60 * wander * (noise(x / 420, 0 * x + 9, seed + 1, 2) - .5)
    r = np.hypot(z - heart, under) + .8 * wander * ring * (noise(x / 150, z / 45, seed + 2, 3) - .5) + .2 * ring * (noise(x / 14, z / 3, seed + 4, 2) - .5)
    desk_top = cuts is None
    if desk_top:
        # Rings bow over buried knots, long along the grain. Centres and rise in mm on this board.
        for centre, across, rise in ((-493, 249, 22), (518, 430, 9), (-145, 625, 19)):
            r -= rise * np.exp(-((x - size[0] / 2 - centre) / (5 * rise)) ** 2 - ((z - across) / (1.6 * rise)) ** 2)
    years = int(2 * r.max() / ring) + 40
    lean = np.convolve(R.normal(size=years + 11), np.full(12, 12 ** -.5), 'valid')  # runs of good years and of lean ones
    ends = np.cumsum(np.exp(.35 * lean + .25 * R.normal(size=years)))
    count = np.interp(r / ring, ends, np.arange(years))
    year, k = count.astype(int), count % 1
    late = BL.smooth(.25, .95, k) ** 1.5 * (1 - BL.smooth(.95, 1., k)) * R.uniform(.45, 1., years)[year]
    run = max(int(35 / size[0] * texels[0]), 1)  # fibres and pores: 35 mm streaks
    streak = np.cumsum(R.normal(size=(texels[1], texels[0] + run)), 1)
    streak = (streak[:, run:] - streak[:, :-run]) / math.sqrt(run)
    broad = noise(z / 55, x / 1300, seed + 3, 3) - .5  # heartwood and sapwood, the board's slow changes
    # Long rubs break up into smaller patches where hard late wood stands proud of the softer spring growth.
    cloud = functools.partial(clouds, R, size, texels)
    handling, repair = rubbed(x, z, size, cuts)
    wear = .72 * cloud(145, 83) + .48 * cloud(48, 26) + .28 * cloud(13, 7) + .18 * cloud(3, 2)
    pores = cloud(5, .85)
    # Sample a neighbouring strip 25 mm across the grain for the younger replacement.
    if repair is not None:
        insert, seam = splice(x, z, repair)
        late = late * (1 - insert) + np.roll(late, round(25 * texels[1] / size[1]), axis=0) * insert
        handling *= 1 - .65 * insert
    # Years of wiping first polish the film, then break it through along the harder growth.
    contact = 1.55 * handling + .64 * wear + .22 * late + .065 * pores
    polish = BL.smooth(-.32, 1.38, contact)
    bare = BL.smooth(1.54, 2.62, contact + .105 * streak)
    marks = scuffs(R, size, texels) * (.2 + .8 * polish)
    pits = BL.smooth(1.6, 2.6, cloud(2.4, 1.1) + .42 * pores + .65 * bare)
    # The worn film reveals the rings until the wood itself starts to bleach.
    wood = -late * (.54 + .53 * polish - .59 * bare) if desk_top else -late
    stain = mottle * broad + depth * wood + .105 * streak + .094 * pores + .22 * wear
    stain += .09 * polish + .98 * marks - .58 * pits
    height = relief * (late + .12 * streak + .11 * pores) * (1 - .42 * polish) - .03 * (marks + pits)
    height += .032 * cloud(22, 8) - .064 * bare  # mm of uneven finish and loss
    # Principled squares roughness to get GGX alpha.
    rough = (.316 if desk_top else .61) - .138 * polish + .206 * bare + .015 * pores + .15 * (marks + pits)
    if desk_top:
        ink = desk_stains(x - size[0] / 2, z, pores, wear)
        # Broad streaks where early wood has hollowed under a wiping cloth.
        furrows = cloud(102, 5) + .46 * cloud(42, 2.8)
        # A rag cuts first on the ridges of a cupped board, in long runs across the top.
        rub = BL.smooth(.35, 1.67, .8 * handling + .38 * wear + .3 * furrows + .43 * cloud(185, 33))
        stain += .14 * furrows - 1.49 * ink + .33 * rub
        height += .024 * furrows * (.38 + bare) - .075 * rub
        rough += .14 * ink - .045 * rub
        tone_ = np.exp(stain[..., None] + bare[..., None] * (.40, .73, .97))
        tone_ = tone_ / tone_.mean((0, 1)) * color
    else:
        # Exposed wood tends to honey, then grey. The sheltered stock keeps its deep brown.
        if repair is not None:
            stain += .78 * insert - .94 * seam
            height -= .18 * seam + .055 * insert
            rough += .08 * seam
            dent = bruises(x, z, repair, pores)
            height -= .86 * dent  # mm at the deepest point
            rough += .12 * dent
            bare = np.maximum(bare, BL.smooth(.04, .55, dent))
            stain -= .48 * dent ** 2
        tone_ = color * np.exp(stain[..., None] + bare[..., None] * (1.26, 1.44, 1.58))
    grain = {'type': 'principled', 'base_color': picture(tone_), 'specular': .52 if desk_top else .4,
             'roughness': field(np.clip(rough, .18, .85))}
    if desk_top:
        # Finished wood (Marschner et al., 2005): a coloured lobe, narrow along the grain, stands in for the fibre cone.
        height += .09 * cloud(390, 70)
        # The fibre colour follows the base with a fixed gain, leaving only the lobe weight to store.
        shine = .39 - .225 * polish + .18 * bare + .03 * pores + .12 * pits - .14 * ink
        fibres = {'type': 'roughconductor', 'material': 'none', 'distribution': 'ggx', 'alpha_u': .16, 'alpha_v': .42, 'specular_reflectance': picture(tone_ * 2.45)}
        grain = {'type': 'blendbsdf', 'weight': field(np.clip(shine, .08, .8)), 'a': grain, 'b': fibres}
    return two({'type': 'bumpmap', 'arbitrary': field(height), 'scale': 1 / MM, 'bsdf': grain})


def joinery(size, cuts, seed, members=None):
    # Spend the resolution across the narrow rings, about seven samples per year.
    texels = tuple(np.ceil(size / (1.3, .4)).astype(int))
    return sawn((.052, .023, .012), size, texels, seed, pith=(-140., 70.), ring=2.8, depth=.76, relief=.032,
                mottle=1.25, wander=1.6, cuts=zip(members or [None] * len(cuts), cuts, strict=True))


TAPER = .05                               # mm the log's surface falls away from its heart line a mm along


def desk(parts):
    x, z = np.meshgrid([-DESK_HALF, DESK_HALF], [WINDOW_Z, DESK_HALF], indexing='ij')
    size = (2 * DESK_HALF * MM, (DESK_HALF - WINDOW_Z) * MM)
    look = sawn(SHOIN['desk'], size, (2048, 3584), 5, pith=(DESK_HEART, 110.), ring=5.3, depth=.70,
                relief=.023, mottle=1.24, wander=3.6)
    add(parts, 'desk', np.stack([x, np.full_like(x, DESK_Y), z], -1).reshape(-1, 3), [[0, 1, 3], [0, 3, 2]], look, np.array([[0, 0], [0, 1], [1, 0], [1, 1]], float))


DESK_HEART = 800.                         # mm from the window: the arches of the grain run in front of the sheet


def washi(size, seed, mended):
    """A leaf's paper from the lower left. Paste and water yellow it first at the foot."""
    R = np.random.default_rng(seed)
    texels = tuple(np.ceil(size * 2).astype(int))  # half-mm fibres
    x, y = [(np.arange(n, dtype=np.float32) + .5) * span / n for n, span in zip(texels, size)]
    x, y = x[None, :], y[:, None]
    cloud = functools.partial(clouds, R, size, texels)
    formation = .035 * cloud(8, 8) + .023 * cloud(30, 30)
    im = Image.new('L', texels); draw = ImageDraw.Draw(im)
    for _ in range(round(np.prod(size) / 65)):  # a few conspicuous fibres per square cm
        p, a, bend, line = R.uniform(0, texels), R.uniform(0, 2 * np.pi), R.normal(0, .12), []
        for _ in range(int(R.uniform(6, 16))):
            line.append(tuple(p)); p = p + 2 * np.array((np.cos(a), np.sin(a))); a += bend + R.normal(0, .12)
        draw.line(line, fill=int(R.uniform(60, 255)), width=1)
    uneven = cloud(65, 80)
    tide = y - 21 - 13 * uneven - 68 * formation
    age = .53 + .17 * uneven + .54 * BL.smooth(16., -8., tide)
    age += .41 * np.exp(-(tide / 2.5) ** 2)
    k = 1 + formation - .13 * np.asarray(im, np.float32) / 255
    if mended:
        # One bottom pane re-papered up to the lattice, leaving the old pasted margin.
        cell = size[0] / KUMIKO_ACROSS
        edge = np.minimum(np.minimum(x - cell, 2 * cell - x), np.minimum(y, KUMIKO_UP - y))
        age *= 1 - .94 * BL.smooth(5., 7., edge + formation * 13)
        k *= 1 - .21 * BL.smooth(2., 4., edge) * BL.smooth(10., 8., edge + formation * 19)
    whole = PAPER_BACK + PAPER_THROUGH
    pulp = (k / k.mean())[..., None] * whole * PAPER_TINT
    pulp *= 1 - np.clip(age, 0, 1.4)[..., None] * (.105, .19, .32)
    return {**thin((1, 1, 1), 2 * PAPER_THROUGH / whole), 'base_color': picture(pulp)}


def plaster():
    """Sand and broad changes of colour in the little wall above the head beam."""
    cloud = functools.partial(clouds, np.random.default_rng(22), (WALL_TILE, WALL_TILE), (512, 512))
    earth = 1 + .09 * cloud(170, 120) + .04 * cloud(35, 18) + .08 * cloud(2, 2)
    return two({'type': 'diffuse', 'reflectance': picture(earth[..., None] * (.30, .227, .139), 'mirror')})


WALL_TILE = 560.                              # mm of earthen plaster, mirrored past its ends


PULL = 5.                                 # mm either side of the straight edge, less than 8 mm even on the diagonal
FRINGE = 1.8 * PULL                       # mm, above 1.5 times the pull (peak slope of smoothstep)


def deckle(count, span, seed):
    """A damp tear follows a few long pulls. Short bundles of kozo come away together at the joins."""
    R = np.random.default_rng(seed)
    s = np.linspace(0, span, count)

    def pulls(low, high):
        steps = np.r_[0., np.cumsum(R.uniform(low, high, int(span / low) + 1))]
        return np.interp(s, steps, R.uniform(-1, 1, len(steps)))

    drag = pulls(36, 109)
    tufts = BL.smooth(-.55, .6, pulls(5, 28))
    fibres = R.normal(size=count) * (.26 + .48 * tufts)
    torn = 2.8 * drag + 1.5 * pulls(3, 13) * tufts + fibres
    # Let the corner follow the slow pull. Crossing tears need a quiet margin to avoid folding the mesh.
    margin = BL.smooth(FRINGE, 1.5 * FRINGE, np.minimum(s, span - s))
    torn = drag + margin * (torn - drag)
    return mm(np.clip(torn - torn.mean(), -PULL, PULL))


def sheet_of_paper(parts, time_of):
    """The page's sheet (colour and fibre tile as backdrop.js lays them), torn at the edges and cockled a little."""
    tile = paper_tile()
    albedo = unsrgb(paper_srgb(time_of, tile)) * PAPER_ALBEDO
    (cx, cz), (hw, hh) = SHOIN['sheet']['at'], SHOIN['sheet']['half']
    a, b = np.meshgrid(np.linspace(-1, 1, 700), np.linspace(-1, 1, 520), indexing='ij')
    px, pz = cx + a * hw, cz + b * hh
    # Keep the fibre tile in register with the page.
    ex = sum(deckle(a.shape[1], 2 * hh * MM, 41 + side) * BL.smooth(FRINGE, 0., (1 - side * a) * hw * MM) for side in (-1, 1))
    ez = sum(deckle(b.shape[0], 2 * hw * MM, 51 + side)[:, None] * BL.smooth(FRINGE, 0., (1 - side * b) * hh * MM) for side in (-1, 1))
    rim = np.clip(np.maximum(np.abs(a), np.abs(b)) - .95, 0, 1) / .05
    lie = float(mm(.55)) * (noise(px / mm(95) + 3, pz / mm(70) + 5, 13, 2) - .5) * (1 - rim)  # as handmade paper cockles
    lie = lie - (PAPER_Y - DESK_Y - float(mm(.12))) * BL.smooth(0, 1, rim) + float(mm(1.6)) * rim ** 2 * np.clip(noise(px / mm(120) + 9, pz / mm(120) + 2, 29, 2) - .52, 0, 1)
    # The near corner, often lifted, no longer lies quite flat.
    from_tip = (1 + a) * hw + (1 - b) * hh
    lie += mm(2.2) * np.maximum(1 - from_tip / mm(24), 0) ** 2
    pulp = tile.mean(-1); pulp = (pulp - pulp.mean()) / max(pulp.std(), 1e-6)
    wide = SHOIN['sheet']['fibre']  # one fibre tile, as the page's lamp reads it (ground-shadow.js)
    uv = np.stack([px / wide, pz / (wide * tile.shape[0] / tile.shape[1])], -1).reshape(-1, 2)
    look = {'type': 'bumpmap', 'arbitrary': field(.025 * pulp, 'repeat'), 'scale': 1 / MM, 'bsdf': {'type': 'diffuse', 'reflectance': picture(albedo, 'repeat')}}
    surface(parts, 'paper', px + ex, pz + ez, PAPER_Y + lie, two(look), uv)


def window(parts):
    """A tsuke-shoin's window: a low sill on the board, four small shoji of which the right two are slid behind the left two, so
    SHOIN.window.open is nothing but air; the post right of it, the head beam and the small wall over it."""
    left, right = SHOIN['window']['open']
    half = DESK_HALF
    leaf, stile, rail, bar, up, deep, post, shy, lap, edge = (float(mm(v)) for v in (LEAF, STILE, RAIL, KUMIKO, KUMIKO_UP, LEAF_DEEP, POST, LEAF_SHY, LEAF_LAP, EDGE))
    sill = [(x0, DESK_Y - float(mm(20)), WINDOW_Z - SHOIN['window']['deep'], x1, SILL_Y, WINDOW_Z) for x0, x1 in ((-half, right), (right + post, half))]
    timber(parts, 'sill', sill, functools.partial(joinery, members=['sill'] * len(sill)), shy)  # planed no farther than the leaves stand back
    head, head_high = DESK_Y + float(mm(HEAD)), float(mm(HEAD_HIGH))

    def quad(name, x0, x1, y0, y1, z, look, size=None):
        V = np.array([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]])
        uv = (V[:, :2] + 7 * z) * MM / WALL_TILE if size is None else (V[:, :2] - V[0, :2]) * MM / size
        add(parts, name, V, [[0, 1, 2], [0, 2, 3]], look, uv)

    def shoji(name, x0, track, mended=False):
        x1, front = x0 + leaf, WINDOW_Z - shy - track * deep
        back, foot, top = front - deep * LEAF_THICK, SILL_Y + rail, head - stile
        inside, face = (x0 + stile, x1 - stile), front - edge  # the rails stand between the stiles, back by what is planed off those
        frame = {'upright': (x0, SILL_Y, back, x0 + stile, head, front),
                 'grip': (x1 - stile, SILL_Y, back, x1, head, front),
                 'spliced' if mended else 'rail': (inside[0], SILL_Y, back, inside[1], foot, face),
                 'top': (inside[0], top, back, inside[1], head, face)}
        timber(parts, name + '-frame', frame.values(), functools.partial(joinery, members=frame.keys()), edge)
        inset = back + edge / 4
        assert back < inset - edge / 8 and inset + bar <= face, f'{name}: kumiko leaves the shoji frame'
        bars = [(x - bar / 2, foot, inset, x + bar / 2, top, inset + bar) for x in inside[0] + (leaf - 2 * stile) * np.arange(1, KUMIKO_ACROSS) / KUMIKO_ACROSS]
        bars += [(inside[0], y, inset + edge / 8, inside[1], y + bar, inset + bar - edge / 4) for y in np.arange(foot + up, top, up)]  # clear of the uprights front and back
        timber(parts, name + '-kumiko', bars, joinery, edge / 3)
        size = np.array([inside[1] - inside[0], top - foot]) * MM
        paper = washi(size, zlib.crc32(name.encode()), mended)
        quad(name + '-paper', *inside, foot, top, inset - edge / 8, paper, size)
        if mended:
            # A narrow scrap pasted behind a thumb's wear beside the stile, edges torn to fit (mm).
            r = np.random.default_rng(37)
            corners = np.array([[-41, 39], [-2, 38], [-3, 96], [-39, 98]])
            samples = 36  # roughly one bundle of fibres per mm of edge
            rim = np.concatenate([np.linspace(a, b, samples, endpoint=False) for a, b in zip(corners, np.roll(corners, -1, 0))])
            # Only move points across an edge, never past their neighbours.
            rim += r.uniform(-.63, .63, rim.shape) * np.repeat([[0, 1], [1, 0]] * 2, samples, axis=0)
            xy = mm(np.vstack([corners.mean(0), rim])) + (inside[1], foot)
            # Keep the pasted layer just behind the paper and inside its frame.
            points = np.column_stack((xy, np.full(len(xy), inset - edge / 5)))
            i = np.arange(1, len(points))
            faces = np.column_stack((np.zeros_like(i), i, np.roll(i, -1)))
            add(parts, name + '-patch', points, faces, thin((.91, .88, .81), 1.32))

    for i in range(2):
        x0 = left - (2 - i) * leaf
        shoji(f'shoji-closed{i}', x0 if i else x0 - lap, i % 2)  # the far one leaves its track to the slid leaf that meets it there
        shoji(f'shoji-slid{i}', x0 - lap, 1 - i % 2, mended=i == 1)  # the edge of the one behind shows past the one before it
    timber(parts, 'post', [(right, DESK_Y - float(mm(20)), WINDOW_Z - post, right + post, head, WINDOW_Z)], functools.partial(joinery, members=['upright']), POST_EDGE * post)
    timber(parts, 'head', [(-half, head, WINDOW_Z - float(mm(60)), half, head + head_high, WINDOW_Z)], joinery, edge)
    quad('wall', -half, half, head + head_high, head + float(mm(900)), WINDOW_Z - float(mm(20)), plaster())


def brass(V, F):
    """Follow the turned profile from the foot to the spike. A cloth brightens shoulders and skips the hollows."""
    # The lathe wrote successive rings. Round off the OBJ's error round each circle.
    def rings(points):
        return np.round(np.column_stack((np.hypot(points[:, 0], points[:, 1]), points[:, 2])), 4)

    profile = rings(V)
    profile = profile[np.r_[True, np.any(np.diff(profile, axis=0), axis=1)]]
    step = np.diff(profile, axis=0)
    arc = np.r_[0., np.cumsum(np.linalg.norm(step, axis=1))]
    bend = np.diff(np.unwrap(np.arctan2(step[:, 1], step[:, 0])))
    # Break only sharp steps. The turned dome and shaft need continuous reflections.
    V, F, _ = edge_split(V, F, 55.)
    distance = dict(zip(map(tuple, profile), arc))
    along = [distance[ring] for ring in map(tuple, rings(V))]
    r = np.hypot(V[:, 0], V[:, 1])
    # Fold the two halves onto one semicircle, keeping the normals continuous at the seam.
    theta = np.arccos(np.clip(V[:, 0] / np.maximum(r, 1e-6), -1, 1))
    uv = np.column_stack((theta / np.pi, along / arc[-1]))

    width, height = 512, 1280  # sub-mm marks on the metal
    t = (np.arange(height) + .5) * arc[-1] / height
    angle = (np.arange(width) + .5) * np.pi / width
    radius, up = (np.interp(t, arc, a)[:, None] for a in profile.T)
    x, y = radius * np.cos(angle), radius * np.sin(angle)
    # Project onto the metal in mm so the patina keeps its scale round the stem and over the lip.
    mottling = noise((x + .6 * up) / 6, (y - .8 * up) / 6, 73) - .5
    flecks = noise((y + up) / 1.8, (x - .4 * up) / 1.8, 74, 3) - .5
    ridges = np.exp(-((t[:, None] - arc[None, 1:-1]) / 1.15) ** 2) @ bend  # mm either side of a turn
    # The slim stem gets handled, the recesses by its collars stay dull.
    grip = 1 - BL.smooth(.10, .25, radius / profile[:, 0].max())
    # Handling clears broad areas of the brown oxide. The lip stays bright even where the dish has dulled.
    bloom = noise((x + .3 * up) / 19, (y - up) / 17, 76, 3) - .5
    clean = BL.smooth(-.18, .22, 1.45 * bloom + .7 * mottling + .37 * flecks)
    buff = BL.smooth(-.63, 1.92, .56 * clean + .83 * mottling + .38 * flecks + ridges[:, None] + .38 * grip)
    buff *= .56 + .44 * clean
    # Linear F0 of browned and freshly rubbed brass, estimated by eye. The room supplies the highlights.
    dark, bright = np.array((.064, .039, .021)), np.array((.83, .69, .39))
    metal = dark + (bright - dark) * buff[..., None]
    oxide = BL.smooth(.11, .39, -bloom - .61 * mottling - .55 * flecks) * (1 - buff)
    metal += (np.array((.039, .067, .056)) - metal) * oxide[..., None]
    look = two({'type': 'principled', 'metallic': field(1 - oxide), 'base_color': picture(metal),
                'roughness': field(.312 - .147 * buff + .115 * oxide)})
    return V, F, uv, look


def candlestick(parts):
    """scripts/room/shokudai.obj, standing on the desk under ROOM.candle.at."""
    pieces = load_obj(MODEL['shokudai'])
    V, F, uv, look = brass(*pieces.pop('dai'))
    add(parts, 'dai', stood(V), F, look, uv, smooth=True)
    looks = {'rosoku': diffuse(WAX), 'shin': diffuse((.02, .015, .01))}
    for name, (V, F) in pieces.items():
        add(parts, name, stood(V), F, looks[name])


def stood(V):
    """The candlestick's points where it stands."""
    x, _, z = ROOM['candle']['at']
    return stand(V, (x, PAPER_Y, z), float(mm(1)) * candle_scale())


WAX = (.78, .66, .46)
WAX_WALK, WAX_ALBEDO = 2., (.9985, .995, .982)  # mm between one scattering in the wax and the next, and what each leaves of the light: a guess by eye, no measurement was found


def wax_glow(parts, lamps, layout):
    """The candle as the camera sees it, of wax the light goes into: a small picture of its own (volpath; the whole room so would take hours), and
    the pixels of it that are wax. -> (where, light, share)."""
    waxen = {**parts['rosoku'], 'b': {'type': 'roughdielectric', 'distribution': 'ggx', 'alpha': .35, 'int_ior': 1.44, 'ext_ior': 1.},
             'interior': {'type': 'homogeneous', 'albedo': rgb(WAX_ALBEDO), 'sigma_t': MM / WAX_WALK, 'phase': {'type': 'hg', 'g': 0.}}}
    scene = mi.load_dict({'type': 'scene', **lamps, **parts, 'rosoku': waxen})
    box = crop_round(stood(load_obj(MODEL['shokudai'])['rosoku'][0]), layout, 6)
    light = trace(scene, mi.load_dict(camera_film(layout, box)), WAX_SPP, per=256, label=f'{layout} wax', bare=True, integrator={'type': 'volpath', 'max_depth': 400, 'rr_depth': 200})
    near = [depth_of(mi.load_dict({'type': 'scene', 'a': parts[k]}), layout, box) for k in ('rosoku', 'dai', 'shin')]
    return where(box), light, (near[0] < np.minimum(near[1], near[2])).mean((1, 3))[..., None]


WAX_SPP = 1536


FOOT_RIM = SITE['footRimMm']  # the candlestick's foot is widest within this of the desk (it is chamfered underneath)


def candle_scale():
    """The model (mm, z up) is scaled until its foot is SHOIN.stand wide: the page leaves that circle of the sheet to it (scripts/room.test.mjs)."""
    foot = load_obj(MODEL['shokudai'])['dai'][0]
    return SHOIN['stand'] / float(mm(np.hypot(foot[foot[:, 2] < FOOT_RIM, 0], foot[foot[:, 2] < FOOT_RIM, 1]).max()))


@functools.cache
def flame():
    """The warosoku's flame (scripts/candle-flame.py: a laminar diffusion flame filled with glowing soot): its fields, and the round thing that
    lights the room in its place, whose skin glows: heights over the wax (mm), half widths there (to half the brightness) and the radiance of the
    skin, so that each height sends out as much as the line of sight through the real one gathers from the side; and the height its light comes
    from as a whole. The camera does not see that skin (behind_flame). Soot at some 1880 K, white balanced as
    ROOM.candle.color says. The model's blue at the root is left out: how much there is of it is a guess in it, and photographs of rooms lit by
    warosoku, exposed for the room as this one is, show none."""
    spec = importlib.util.spec_from_file_location('candle_flame', ROOT / 'scripts/candle-flame.py')
    model = importlib.util.module_from_spec(spec); sys.modules[spec.name] = model; spec.loader.exec_module(model)
    with np.errstate(over='ignore'):
        fields = model.build_flame_fields(model.PRESETS['WAROSOKU'], FLAME_STEP)
        seen = model.integrate_horizontal_ortho(fields)[0]
    z, red = np.asarray(fields['z_m']) * 1e3, seen[..., 0]  # soot is all of the red
    row = red.sum(1)
    on = row > row.max() * .05
    wide = np.maximum((red > red.max(1, keepdims=True) / 2).sum(1) * FLAME_STEP / 2, FLAME_STEP)
    glow = (row * FLAME_STEP / (2 * wide))[:, None] * ROOM['candle']['color']
    return fields, z[on], wide[on], glow[on], float((z * row).sum() / row.sum())


FLAME_STEP = .25                          # mm


def behind_flame(parts, lamps, layout):
    """What stands behind the flame, for the flame itself is a moving picture of its own, laid over this one (scripts/bake-flame.py): the pixels its
    skin hides, traced again with lights along its middle in its place, which nobody sees. -> (where, light, share)."""
    z, wide, glow, middle_ = flame()[1:]
    lights = {k: v for k, v in lamps.items() if k != 'flame'}
    for n, at in enumerate(np.array_split(np.arange(len(z)), 12)):
        light = (glow[at] * (2 * wide[at] * FLAME_STEP)[:, None]).sum(0) / MM ** 2 * flame_scale()
        lights[f'flame{n}'] = {'type': 'point', 'position': [float(v) for v in ROOM['candle']['at'] + np.array((0, float(mm(z[at].mean() - middle_)), 0))], 'intensity': rgb(light)}
    V, F, _ = flame_mesh()
    box, skin = crop_round(V, layout, 8), mi.load_dict({'type': 'scene', 'a': {'type': 'ply', 'filename': str(TMP / 'flame.ply')}})
    light = trace(mi.load_dict({'type': 'scene', **lights, **parts}), mi.load_dict(camera_film(layout, box)), BEHIND_SPP, per=256, label=f'{layout} behind the flame', bare=True)
    hidden = np.isfinite(depth_of(skin, layout, box)).mean((1, 3))
    share = np.clip(np.asarray(Image.fromarray((hidden > 0).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.BoxBlur(1)), float) / 255, 0, 1)
    return where(box), light, share[..., None]


BEHIND_SPP = 1024


def crop_round(V, layout, pad):
    """The part of the picture the points V lie in, with `pad` pixels round it, in hdrfilm's words."""
    (w, h), ref, q = pixels(layout), SITE['ref'][layout], V - middle(layout)
    c, r = (q @ RIGHT / ref['w'] + .5) * w, (.5 - q @ UP / ref['h']) * h
    x0, x1, y0, y1 = max(int(c.min()) - pad, 0), min(int(c.max()) + pad + 1, w), max(int(r.min()) - pad, 0), min(int(r.max()) + pad + 1, h)
    return {'crop_offset_x': x0, 'crop_offset_y': y0, 'crop_width': x1 - x0, 'crop_height': y1 - y0}


def where(box):
    return np.s_[box['crop_offset_y']:box['crop_offset_y'] + box['crop_height'], box['crop_offset_x']:box['crop_offset_x'] + box['crop_width']]


def depth_of(scene, layout, box, n=4):
    """How far along the camera's rays the scene lies (inf: nowhere), n x n to a pixel of `box`: (rows, n, columns, n)."""
    (w, h), ref = pixels(layout), SITE['ref'][layout]
    cc, rr = np.meshgrid(box['crop_offset_x'] + (np.arange(box['crop_width'] * n) + .5) / n, box['crop_offset_y'] + (np.arange(box['crop_height'] * n) + .5) / n)
    O = (middle(layout) - VIEW * CAMERA_BACK + ((cc / w - .5) * ref['w'])[..., None] * RIGHT + ((.5 - rr / h) * ref['h'])[..., None] * UP).reshape(-1, 3).astype(np.float32)
    si = scene.ray_intersect(mi.Ray3f(mi.Point3f(*O.T), mi.Vector3f(*[float(v) for v in VIEW])))
    return np.where(np.array(si.is_valid()), np.array(si.t), np.inf).reshape(box['crop_height'], n, box['crop_width'], n)


def flame_mesh():
    """The flame standing on the wax so that its light comes from ROOM.candle.at, and for each vertex the place of its height in the picture of its radiance."""
    _, z, wide, _, middle_ = flame()
    pick = np.unique(np.linspace(0, len(z) - 1, 64).astype(int))
    n, p = 24, np.arange(24) / 24 * 2 * np.pi
    high, r = np.r_[z[pick[0]], z[pick], z[pick[-1]]], np.r_[0, wide[pick], 0]
    V = np.stack([(r[:, None] * np.cos(p)).ravel(), np.repeat(high - middle_, n), (r[:, None] * np.sin(p)).ravel()], -1)
    q = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(r) - 1) for j in range(n)]
    v = np.repeat((high - z[0]) / (z[-1] - z[0]), n)
    return mm(V) + ROOM['candle']['at'], np.array([f for a, b, c, d in q for f in ((a, c, b), (a, d, c))]), v


def to_candle():
    """From the middle of the sheet to the flame."""
    cx, cz = SHOIN['sheet']['at']
    return np.array(ROOM['candle']['at'], float) - [cx, PAPER_Y, cz]


@functools.cache
def flame_scale():
    """What the flame's radiance is multiplied by, so that its brightest channel gives the middle of the sheet CANDELA."""
    V, F, v = flame_mesh()
    glow = flame()[3][:, 0]
    at = np.interp(v[F].mean(1), np.linspace(0, 1, len(glow)), glow)
    faces = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]) / 2  # area along each normal
    return CANDELA / (np.clip(faces @ (-to_candle() / np.linalg.norm(to_candle())), 0, None) * at).sum()


def candle_on_sheet():
    """The luminance of the candle's irradiance at the middle of the sheet: what the eye at night is adapted to."""
    away = to_candle()
    return CANDELA * away[1] / np.linalg.norm(away) ** 3 * (LUMA @ ROOM['candle']['color'])


def flame_light():
    V, F, v = flame_mesh()
    wax = PAPER_Y + float(mm(load_obj(MODEL['shokudai'])['rosoku'][0][:, 2].max() * candle_scale()))
    foot = ROOM['candle']['at'][1] - float(mm(flame()[4]))
    assert abs(foot - wax) < mm(1.5), (foot, wax, 'the flame of ROOM.candle.at does not stand on the wax of shokudai.obj')
    size = math.sqrt((V[:, 1].max() - foot) / 2 * np.ptp(V[:, 0]) / 2)
    assert abs(size - ROOM['candle']['flame']) < 3, (size, 'ROOM.candle.flame is not the half size of the flame')
    TMP.mkdir(parents=True, exist_ok=True)
    BL.write_ply(TMP / 'flame.ply', V, F, np.stack([np.full_like(v, .5), v], -1))
    glow = {'type': 'bitmap', 'bitmap': mi.Bitmap((flame()[3] * flame_scale())[:, None].astype(np.float32)), 'raw': True, 'wrap_mode': 'clamp'}
    return {'type': 'ply', 'filename': str(TMP / 'flame.ply'), 'b': {'type': 'null'}, 'emitter': {'type': 'area', 'radiance': glow}}  # the camera looks through it (trace)


# ---- the garden, by season. Its own frame: real millimetres, x along the window, y over the garden's ground, z out (negative) from GARDEN_AT.
GARDEN_AT = (-1800., -4950.)              # mm along the window and out from it: over the sill the seated eye sees the ground from 6.6 m out


def place(x, y, z):
    return np.stack(np.broadcast_arrays(mm(np.asarray(x) + GARDEN_AT[0]), DESK_Y + mm(np.asarray(y) - GARDEN_DROP), WINDOW_Z + mm(np.asarray(z) + GARDEN_AT[1])), -1)


# x, z of each thing's foot in the garden's mm, composed for the desktop's home view (checked below)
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
RAIL_THICK, CAP_THICK = 20, 40  # radius of the fence's rails (押縁) and of its cap (玉縁)
FENCE_HIGH = 1360           # the canes; the cap and what lies on it sit on their tops
WOOD_BEHIND = 1500          # how far beyond the fence the wood begins
GARDEN_ENDS = (-14000, 16000)  # ground and fence along the window: past what the widest stage shows
def sill_v(u):
    """How high on the picture the sill's far edge lies at u."""
    y, z = SILL_Y, WINDOW_Z - SHOIN['window']['deep']
    x = TARGET[0] + (u - np.array((0, y - TARGET[1], z - TARGET[2])) @ RIGHT) / RIGHT[0]
    return np.array((x - TARGET[0], y - TARGET[1], z - TARGET[2])) @ UP


def composed(points):
    """The lantern stands at 62-72% of a 1440x900 desktop's width, the whole of it in the home view and clear of the sill."""
    view, q = SITE['desktop'], through_window(points) - TARGET
    u, v = q @ RIGHT, q @ UP
    u0, u1, v0, v1 = u.min(), u.max(), v.min(), v.max()
    at = ((u0 + u1) / 2 - view['left']) / (view['right'] - view['left'])
    print('lantern at', round(float(at), 3), 'of a desktop, over the sill', round(float(v0 - sill_v(u0))), 'under the top', round(float(view['top'] - v1)), '(plate units)')
    assert .62 <= at <= .72 and v0 > sill_v(u0) and u1 < view['right'] and v1 < view['top'], 'the lantern is out of place'


def ground_in_view():
    """The part of the ground the window shows on any stage, in the garden's frame: x from, to, z from, to (mm). Up to the fence; to the sides and near, all that is over the sill."""
    seen = []
    for layout in LAYOUTS:
        half = SITE['ref'][layout]['w'] / 2
        for u in np.linspace(max(-half, (np.array((SHOIN['window']['open'][0], SILL_Y, WINDOW_Z)) - TARGET) @ RIGHT), half, 9):
            way = on_window_at(u, sill_v(u)) - SEAT
            near = way * float(mm(GARDEN_DROP) + SEAT[1] - DESK_Y) / -way[1]
            fence = way * (WINDOW_Z + float(mm(FENCE_Z + GARDEN_AT[1])) - SEAT[2]) / way[2]
            seen += [(P + SEAT - (0, 0, WINDOW_Z))[[0, 2]] * MM - GARDEN_AT for P in (near, fence)]
    (x0, z0), (x1, z1) = np.min(seen, 0) - 300, np.max(seen, 0) + 300
    return x0, x1, max(z0, FENCE_Z), z1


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
    W = mm(P) + place(x, 0, z)
    Q, G, open_edges = edge_split(W, F, CREASE)
    assert not open_edges, f'{name} is not closed'
    q = edge_split(P, F, CREASE)[0]
    uv = np.stack([(q[:, 0] + .7 * q[:, 2]) / 1700, (q[:, 1] + .45 * q[:, 2]) / 1700], -1)
    add(parts, f'rock{i}', Q, G, speckled((.016, .02, .021), 3 + 5 * i, 1.7, roughness=.6, specular=.3), uv, True)
    if snow:
        snow_on(parts, f'rock{i}-snow', W, F, float(mm(min(80, .2 * high))), snow, up=.45, over=.62)
    return wide, deep


def bush_shape(D, wide, high, seed):
    """A clipped bush, a lumpy dome, in the directions D (unit) from its foot: how far out it comes there, of its half axes; those (mm); and the noise it is lumpy by."""
    around = lambda k, s: noise(D[..., 0] * k + D[..., 1] * k * .7 + 9, D[..., 2] * k - D[..., 1] * k * .6 + 4, s, 3) - .5
    return 1 + .14 * around(1.6, seed), np.array((wide / 2, high, wide / 2 * np.random.default_rng(seed).uniform(.75, 1.))), around


def snow_lies(D, seed, around):
    """How much of its full depth the snow on a clipped bush has there, 0 to 1."""
    return BL.smooth(.3, .62, D[..., 1] + .2 * around(2.5, seed + 2))


def shrub(parts, name, x, z, wide, high, seed, leaf, snow=None):
    """A clipped bush, snow on what of it faces the sky; its leaves are foliage()'s."""
    t, p = np.meshgrid(np.linspace(0, .62, 40) * np.pi, np.arange(72) / 72 * 2 * np.pi, indexing='ij')
    D = np.stack([np.sin(t) * np.cos(p), np.cos(t), np.sin(t) * np.sin(p)], -1)
    swell, size, around = bush_shape(D, wide, high, seed)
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
    mesh('-snow', swell * (.95 + .17 * snow_lies(D, seed, around)), snow)


BUSH_SEED = 100
CROWN_APART, WOOD_LEAVES, TUFT = 1500., 260000, (90, 190)  # mm from one crown of the wood behind to the next; its tufts of leaves; mm across one


def wood_behind(parts, leaf, others=(), snow=None):
    """Behind the fence: a wood going up a hill, crown by crown (air() throws it out of focus): with the sun behind it what is seen of it is the tops of
    its crowns, lit and lit through. A third are cedars, pointed, the rest round. leaf: the colour of its leaves; others: (share of the round ones,
    their colour); snow: what lies on what faces up. The crowns are a surface, dark as the inside of a tree is, with tufts of leaves all over it."""
    near, R = FENCE_Z - WOOD_BEHIND, np.random.default_rng(71)
    tree = R.random((64, 64, 7))  # a crown's place in its cell (2), its size, height, kind, whose colour, how light

    def crowns(x, z):
        """Height, and whose crown it is, at points of the ground."""
        ci, cj = np.floor(x / CROWN_APART).astype(int), np.floor(z / CROWN_APART).astype(int)
        top, mine = np.zeros(x.shape), np.zeros((*x.shape, 7))
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                t = tree[(ci + di) % 64, (cj + dj) % 64]
                off = np.hypot(x - (ci + di + .15 + .7 * t[..., 0]) * CROWN_APART, z - (cj + dj + .15 + .7 * t[..., 1]) * CROWN_APART) / (CROWN_APART * (.55 + .4 * t[..., 2]))
                up = np.where(t[..., 4] < CEDARS, 1700 * (1 - off), 950 * np.sqrt(np.maximum(1 - off ** 2, 0))) * (.75 + .6 * t[..., 3])
                mine, top = np.where((up > top)[..., None], t, mine), np.maximum(up, top)
        hill = .3 * (near - z) - 700 + 900 * (noise(x / 2600, z / 2600, 71, 3) - .5)  # gentler than the sun is high, so its crowns are lit over one another
        return hill + top + 420 * (noise(x / 330, z / 330, 72, 3) - .5), mine

    x, z = np.meshgrid(np.linspace(*GARDEN_ENDS, 1000), np.linspace(near, -24000, 620), indexing='ij')
    P = place(x, crowns(x, z)[0] - TUFT[0] / 2, z)
    surface(parts, 'wood', P[..., 0], P[..., 2], P[..., 1], diffuse(.35 * np.array(leaf)))
    x, z = R.uniform(*GARDEN_ENDS, WOOD_LEAVES), near - (near + 24000) * R.random(WOOD_LEAVES) ** 1.5  # more where they are near
    y, mine = crowns(x, z)
    lean = np.stack([y - crowns(x + 60, z)[0], np.full(x.shape, 60.), y - crowns(x, z + 60)[0]], -1)
    lean /= np.linalg.norm(lean, axis=1)[:, None]
    colors, looks = np.zeros(len(x), int), []
    for part, color in (*others, (1., leaf)):
        looks += [leaf_look(np.array(color) * light, 1.) for light in LIGHTER]
    shares = np.cumsum([part for part, _ in others])
    colors = np.where(mine[:, 4] < CEDARS, len(shares), np.searchsorted(shares, mine[:, 5], 'right')) * len(LIGHTER) + np.where(mine[:, 4] < CEDARS, 0, (mine[:, 6] * len(LIGHTER)).astype(int))
    if snow:
        looks.append(snow)
        colors = np.where(R.random(len(x)) < BL.smooth(.35, .9, lean[:, 1]), len(looks) - 1, colors)
    tufts = Leaves(petal_shapes(8))
    tufts.put(R, colors, place(x, y, z) + mm(R.normal(0, TUFT[0] / 2, (len(x), 3))), lean + R.normal(0, .55, lean.shape), mm(R.uniform(*TUFT, len(x))))
    tufts.add(parts, 'wood-leaf', looks)


CEDARS, LIGHTER = .33, (.7, 1., 1.4)       # the share of them; how light the leaves of one crown are against another's


def ground_height(x, z, feet):
    """Long soft swells, a hollow and a drift round every foot; x, z and the height in the garden's real mm."""
    y = 100 * (noise(x / 800 + 5, z / 800 + 3, 21, 3) - .5) + 10 * (noise(x / 140, z / 140, 22) - .5)
    for sx, sz, wide, deep in feet:
        d = np.hypot((x - sx) / (wide / 2), (z - sz) / (deep / 2))
        y = y + 85 * np.exp(-((d - 1.2) / .42) ** 2) - 12 * np.exp(-((d - .8) / .2) ** 2)
    return y


def ground(parts, feet, look, uv_tile=None):
    """uv_tile: real mm one tile of the look's picture covers."""
    x, z = np.meshgrid(np.linspace(*GARDEN_ENDS, 900), np.linspace(-32000, -GARDEN_AT[1], 1200), indexing='ij')  # up to the foot of the house
    y = ground_height(x, z, feet)
    P = place(x, y, z)
    uv = np.stack([x / uv_tile, z / uv_tile], -1).reshape(-1, 2) if uv_tile else None
    surface(parts, 'ground', P[..., 0], P[..., 2], P[..., 1], look, uv)


LANTERN_SUNK = 12  # mm of its feet under the ground
LANTERN_OBJ = load_obj(MODEL['lantern'])  # mm, z up


def lantern(parts, snow=None):
    """The yukimi lantern, granite; returns its footprint (x, z, width, depth) and the middle of its fire box."""
    lx, lz = LANTERN
    at, unit = place(lx, -LANTERN_SUNK, lz), float(mm(1))
    granite = speckled((.13, .12, .105), 61, .9)
    model = {name: (stand(V, at, unit, LANTERN_TURN), F) for name, (V, F) in LANTERN_OBJ.items()}
    for name, (V, F) in model.items():
        uv = np.stack([(V[:, 0] + .7 * V[:, 2]) / mm(400), (V[:, 1] + .3 * V[:, 2]) / mm(400)], -1)
        add(parts, name, V, F, granite, uv)
    if snow:
        for name, thick in (('kasa', 72), ('chudai', 20), ('hoju', 18)):
            snow_on(parts, name + '-snow', *model[name], float(mm(thick)), snow, up=.3, over=.0 if name == 'kasa' else .6)
    composed(np.concatenate([V for V, _ in model.values()]))
    feet, fire = LANTERN_OBJ['ashi'][0], LANTERN_OBJ['hibukuro'][0][:, 2]
    wide, deep = np.ptp(feet[:, 0]), np.ptp(feet[:, 1])
    return (lx, lz, wide, deep), place(lx, (fire.min() + fire.max()) / 2 - LANTERN_SUNK, lz)


def fence(parts, snow=None):
    """Kenninji-gaki: split canes edge to edge, so no sun comes through, each its own shade and height; four rails; snow along the top, deep and thin."""
    shades = ((.23, .17, .08), (.17, .12, .055), (.12, .09, .045), (.2, .17, .10), (.09, .065, .032))
    bamboos = [principled(c, roughness=.5, specular=.3) for c in shades]
    # Of the same old bamboo, its darker shades, and weathered dull: lying, they turn their backs to the sun and moon, and a gloss there outshines the canes.
    rail, cap = diffuse(shades[2]), diffuse(shades[4])
    R = np.random.default_rng(7)
    t, wide = np.linspace(0, np.pi, 6), 43  # a cane's width, in mm
    canes = [([], []) for _ in bamboos]
    for i in range((GARDEN_ENDS[1] - GARDEN_ENDS[0]) // wide):
        V, F = canes[R.choice(len(bamboos), p=(.3, .28, .17, .17, .08))]
        k, cx, top = len(V), GARDEN_ENDS[0] + i * wide, FENCE_HIGH + R.uniform(-15, 45)
        for h in (-60, top):
            V += list(place(cx + wide / 2 * np.cos(t), h, FENCE_Z + 16 * np.sin(t)))
        F += [[k + j, k + j + 1, k + 7 + j] for j in range(5)] + [[k + j, k + 7 + j, k + 6 + j] for j in range(5)]
    for i, ((V, F), look) in enumerate(zip(canes, bamboos)):
        add(parts, f'canes{i}', V, F, look)

    def pole(name, height, radius, out, look):
        xs, q = np.meshgrid(np.linspace(*GARDEN_ENDS, 3), np.linspace(-.5 * np.pi, 1.5 * np.pi, 17), indexing='ij')  # closed tube, seam on the far side
        P = place(xs, height + radius * np.cos(q), FENCE_Z + out + radius * np.sin(q))
        surface(parts, name, P[..., 0], P[..., 2], P[..., 1], look)

    for i, h in enumerate((150, 450, 840, 1230)):  # intervals from the ground 150, 300, 390, 390, then 150 to the top
        pole(f'rail{i}', h, RAIL_THICK, 22, rail)
    cap_at = FENCE_HIGH + 25  # low enough to hide the uneven tops of the canes
    pole('tamabuchi', cap_at, CAP_THICK, 20, cap)
    if snow:
        xs, q = np.meshgrid(np.linspace(*GARDEN_ENDS, 1800), np.linspace(0, np.pi, 10), indexing='ij')
        lie = 15 + 190 * np.clip(noise(xs / 420, q * .3 + 2, 31) - .2, 0, 1)
        P = place(xs, cap_at + .67 * CAP_THICK + lie * np.sin(q), FENCE_Z + 20 + 1.3 * CAP_THICK * np.cos(q))  # sits on the cap and hangs over its sides
        surface(parts, 'fence-snow', P[..., 0], P[..., 2], P[..., 1], snow)


def build_garden(parts, season):
    """The garden every season shares, dressed as SEASONS[season] says; returns the lantern's fire."""
    spec = SEASONS[season]
    snow, leaf = spec['snow'], spec['leaf']
    feet = [(r[1], r[2], *rock(parts, i, *r, snow)) for i, r in enumerate(ROCKS)]
    foot, fire = lantern(parts, snow)
    feet += [foot, CHOZUBACHI_FOOT]
    ground(parts, feet, spec['ground'], spec.get('ground_tile'))
    fence(parts, snow)
    for i, (sx, sz, wide, high) in enumerate(SHRUBS):
        shrub(parts, f'bush{i}', sx, sz, wide, high, BUSH_SEED + i, leaf, snow)
    wood_behind(parts, **spec['wood'])
    if 'dress' in spec:  # what only this season has
        spec['dress'](parts, feet)
    return fire


# What a season changes. Light: sun and day_sky are at solar noon (room-sky.js); moon is at moon_elevation degrees; other slots scale by
# clear-sky atmospheric transmittance. Night values are stated per unit of candle_on_sheet, what the eye is adapted to.
_snow = principled((.82, .84, .88), roughness=.75, specular=.2)
SEASONS = {
    'winter': {
        'ground': _snow, 'ground_mean': (.82, .84, .88), 'snow': _snow,  # snow: what lies on the stones, lantern, fence and bushes; None: nothing does
        'leaf': diffuse((.028, .05, .032)),
        'wood': dict(leaf=(.035, .055, .045), snow=_snow),
        'sun': (5.2, 4.3, 3.1),  # low and warm
        'day_sky': (.2, .27, .42),                      # cold; against the sun it sets how deep the shadows are
        'moon_elevation': 50., 'moon': (.219, .295, .419),  # a cold grey: the snow is not to be the most coloured thing on the page
        'night_sky': (.0118, .0176, .0311),
        'lamp': 19.,                                    # the lantern's: radiance per unit of candle_on_sheet, times (1, .56, .22)
    },
}
# ---- what stays in the garden all year besides the stones, lantern, fence and bushes: the chozubachi and the maple
CHOZUBACHI = (760, -2500, 25.)   # x, z, turn: right of the low stone and a step behind it, where one could kneel to it from the window side
CHOZUBACHI_SIZE = 1.3            # of the model: smaller, and the water does not read through the window
CHOZUBACHI_FOOT = (*CHOZUBACHI[:2], 490 * CHOZUBACHI_SIZE, 430 * CHOZUBACHI_SIZE)  # its footprint: x, z, width, depth


def still_water(tint, alpha=.2):
    """A mirror for what is over it, by colour. Barely rough: a sharp one would show only the fence behind (the camera looks down at it),
    this one takes in the sky above the fence too."""
    return {'type': 'roughconductor', 'material': 'none', 'alpha': alpha, 'specular_reflectance': rgb(tint)}


def chozubachi(parts, water=(.95, .86, .76), snow=None):
    """scripts/room/chozubachi.obj: the stone and the water in it (the tint takes the blue out of the sky it mirrors). Returns the
    triangles of each."""
    x, z, turn = CHOZUBACHI
    looks = {'hachi': speckled((.045, .043, .036), 77, 1.3, roughness=.75, specular=.25), 'mizu': still_water(water)}
    tops = {}
    for name, (V, F) in load_obj(MODEL['chozubachi']).items():
        P = stand(V * CHOZUBACHI_SIZE, (0, -25, 0), 1., turn)
        W = mm(P) + place(x, 0, z)
        Q, G, _ = edge_split(W, F, CREASE)
        q = edge_split(P, F, CREASE)[0]
        uv = np.stack([(q[:, 0] + .7 * q[:, 2]) / 1200, (q[:, 1] + .45 * q[:, 2]) / 1200], -1)
        add(parts, f'choz-{name}', Q, G, looks[name], uv, True)
        tops[name] = (W, F)
        if snow and name == 'hachi':  # on the rim only: the bowl is the water's
            snow_on(parts, 'choz-snow', W, F, float(mm(55)), snow, up=.45, over=.9)
    return tops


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


def petal_shapes(seed, kinds=6):
    """A few cherry petals: a cupped oval with a notch at its end, one unit long."""
    R = np.random.default_rng(seed)
    out = []
    for k in range(kinds):
        a = np.linspace(0, 2 * np.pi, 13)[:-1]
        x, z = np.sin(a) * .4 * R.uniform(.85, 1.15), np.cos(a) * .5
        z[0] -= .12  # the notch
        V = np.concatenate([[[0, 0, 0]], np.stack([x, np.zeros(12), z], -1)])
        V[:, 1] = R.uniform(.3, .8) * (V[:, 0] ** 2 + V[:, 2] ** 2)
        out.append((V, np.array([[0, i, i % 12 + 1] for i in range(1, 13)])))
    return out


class Leaves:
    """Many small leaves (or petals) gathered into one mesh a colour. at, normal: n x 3; size: n, plate units long."""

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


def leaf_look(color, through=1.2):
    """A thin leaf the light comes through."""
    return {'type': 'principledthin', 'base_color': rgb(color), 'roughness': .6, 'diff_trans': through, 'spec_trans': 0., 'eta': 1.3}


def bough(parts, name, points, radii, look, sides=7):
    """A tapering limb through points (mm, of the tree)."""
    P = place(*(np.array(points, float) + (MAPLE_AT[0], 0, MAPLE_AT[1])).T)
    t = np.linspace(0, len(P) - 1, 8 * len(P))
    C = np.stack([np.interp(t, np.arange(len(P)), P[:, k]) for k in range(3)], -1)
    for _ in range(14):  # ease the corners
        C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4
    r = mm(np.interp(t, np.arange(len(P)), radii))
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


def wander(R, a, b, sag, lift, n=4):
    """Points from a to b that do not go straight: they rise on the way, sag at the end and stray a little."""
    a, b = np.array(a, float), np.array(b, float)
    long = np.linalg.norm(b - a)
    t = np.linspace(0, 1, n + 1)[:, None]
    P = a + (b - a) * t + R.normal(0, long * .07, (n + 1, 3)) * np.sin(np.pi * t)
    P[:, 1] += (lift * np.sin(np.pi * t[:, 0] ** .7) - sag * t[:, 0] ** 3) * long
    P[0], P[-1] = a, b - (0, sag * long, 0)
    return P


# The maple: its trunk stands past the right of the desktop's frame, behind the bushes; it forks at different heights into boughs that
# arch in over the right of the garden. Garden real mm, radii thinning outward.
MAPLE_AT = (-900, 250)                    # mm the whole tree stands from where its numbers below have it (x, z): the season is in the home view, and the trunk clear of the fence
LIMBS = {
    'trunk': ([(4700, -100, -3900), (4540, 650, -3840), (4620, 1350, -3770), (4380, 2000, -3720), (4430, 2800, -3860), (4230, 3600, -4020), (3920, 4300, -4060), (3760, 4900, -4200)], [170, 145, 122, 100, 72, 45, 24, 6]),
    'low': ([(4570, 1150, -3790), (3800, 1700, -3500), (3000, 1720, -3350), (2250, 1950, -3100), (1500, 1700, -3000), (850, 1500, -2850), (350, 1520, -2900)],
            [82, 62, 46, 34, 24, 15, 8]),
    'mid': ([(4420, 1900, -3730), (3900, 2550, -3760), (3100, 2620, -3420), (2350, 2980, -3600), (1500, 2850, -3450), (900, 3000, -3650)], [66, 50, 36, 26, 17, 8]),
    'crown': ([(4420, 2750, -3860), (3700, 3750, -4150), (2650, 4350, -4050), (1900, 5150, -4300), (600, 5350, -4100), (-200, 5900, -4200), (-1000, 5850, -4100)],
              [74, 54, 40, 28, 19, 12, 7]),
}
# Pads: the flat sprays of an Acer palmatum's crown, middle x, y, z and radius.
PADS = [(2100, 1500, -3050, 520), (1450, 1780, -3350, 560), (900, 1400, -2700, 430), (300, 1620, -3150, 420), (-50, 1320, -2780, 260),
        (1700, 1100, -2650, 380), (2700, 1300, -2900, 500), (3100, 1900, -3300, 560), (3000, 2350, -3500, 600), (2150, 2750, -4000, 650),
        (1350, 2550, -3300, 480), (650, 2850, -3800, 500), (100, 2750, -3550, 320), (4000, 2900, -3800, 700), (3100, 4100, -4300, 700),
        (1900, 4300, -4200, 520), (4800, 1900, -3400, 650), (5200, 4400, -4200, 800), (1500, 4700, -4300, 620), (500, 5300, -4000, 640),
        (-400, 5200, -4500, 520), (-1100, 6000, -4100, 600), (900, 6200, -4300, 700), (2100, 5300, -3900, 650), (-200, 6600, -4200, 600),
        (1500, 1900, -3350, 420), (2100, 2050, -3100, 480), (1100, 2050, -3000, 360)]
LEAF_LONG = 50.  # mm stalk to tip: the blade is 35 to 60
PAD_LEAF = 230.  # mm² of a pad's radius squared for each leaf


def maple(parts, looks=(), density=1., size=1., snow=None, hang=1.):
    """The tree, the same every season: its wood, and on it leaves of `looks` (which a leaf takes goes by where it is, so colours run in
    patches) or, on bare boughs, a line of `snow`."""
    R, R_leaf = np.random.default_rng(91), np.random.default_rng(92)  # the wood's own, or a season's leaves would bend its boughs
    bark = diffuse((.075, .06, .047))

    def wood(name, points, radii, sides):
        bough(parts, name, points, radii, bark, sides)
        if snow and radii[-1] < 60 and radii[0] >= 10:  # a line along the top of what is not upright; the fine twigs stay dark against the snow
            r = np.array(radii, float)
            bough(parts, name + '-snow', np.array(points, float) + np.stack([0 * r, r * .8 + 3, 0 * r], -1), r * .5 + 3, snow, 6)

    runs, thick = [], []
    for name, (points, radii) in LIMBS.items():
        wood(f'limb-{name}', points, radii, 9)
        if name != 'trunk':
            t = np.linspace(0, len(points) - 1, 80)
            runs.append(np.stack([np.interp(t, np.arange(len(points)), np.array(points, float)[:, k]) for k in range(3)], -1))
            thick.append(np.interp(t, np.arange(len(points)), radii))
    runs, thick = np.concatenate(runs), np.concatenate(thick)
    leaves = Leaves(leaf_shapes(5))
    for i, (px, py, pz, radius) in enumerate(PADS):
        middle = np.array((px, py, pz), float)
        # its branch leaves a limb on the trunk's side of it, at whatever angle that makes
        far = np.linalg.norm(runs - middle, axis=1) + 2000 * (runs[:, 0] < middle[0] + 250)
        k = np.argsort(far)[int(R.integers(0, 6))]
        branch = wander(R, runs[k], middle + R.normal(0, radius * .12, 3), sag=.05, lift=R.uniform(.05, .2), n=5)
        wide = min(thick[k] * .75, 40)
        wood(f'branch{i}', branch, np.linspace(wide, 8, len(branch)), 6)
        tips = []
        for j in range(6):  # twigs fanning out flat from the branch's outer half
            a = j / 6 * 6.283 + R.uniform(-.5, .5)
            tip = middle + np.array((np.cos(a), R.uniform(-.18, .1), np.sin(a) * .8)) * radius * R.uniform(.6, 1.15)
            twig = wander(R, branch[int(R.integers(2, len(branch)))], tip, sag=.09, lift=.1, n=3)
            wood(f'twig{i}-{j}', twig, np.linspace(9, 2.5, len(twig)), 4)
            tips.append(twig)
        if not len(looks):
            continue
        count = int(density * radius ** 2 / PAD_LEAF)
        T = np.array(tips)[R_leaf.integers(0, len(tips), count)]
        along = R_leaf.uniform(.8, 3.15, count)
        k0 = np.clip(along.astype(int), 0, 2)
        on = T[np.arange(count), k0] + (T[np.arange(count), k0 + 1] - T[np.arange(count), k0]) * (along - k0)[:, None]
        at = on + R_leaf.normal(0, 1, (count, 3)) * (radius * .12, radius * .05, radius * .12)
        normal = np.stack([R_leaf.normal(0, .45, count), np.ones(count), R_leaf.normal(.12, .45, count)], -1)
        out = at - middle
        normal[:, [0, 2]] += hang * .45 * out[:, [0, 2]] / radius  # a spray's leaves tip down toward its rim
        patch = noise(at[:, 0] / 620 + 3, (at[:, 2] + at[:, 1]) / 520 + 9, 57, 3) + R_leaf.normal(0, .07, count)
        color = np.clip(((patch - .26) / .48 * len(looks)).astype(int), 0, len(looks) - 1)
        leaves.put(R_leaf, color, place(at[:, 0] + MAPLE_AT[0], at[:, 1], at[:, 2] + MAPLE_AT[1]), normal, mm(LEAF_LONG * size * R_leaf.uniform(.7, 1.2, count)))
    leaves.add(parts, 'momiji', looks)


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


def things_of_the_garden(basin):
    """The meshes that leaves and petals also come to lie on: the basin's stone, the standing stones, the lantern's roof."""
    things = [basin]
    for name, (V, F) in load_obj(MODEL['stones']).items():
        x, z, size, turn = next(r[1:] for r in ROCKS if r[0] == name)
        P = stand((V - [*(V[:, :2].min(0) + V[:, :2].max(0)) / 2, 0]) * size, (0, -SUNK, 0), 1., turn)
        things.append((mm(P) + place(x, 0, z), F))
    at, unit = place(LANTERN[0], -LANTERN_SUNK, LANTERN[1]), float(mm(1))
    things.append((stand(LANTERN_OBJ['kasa'][0], at, unit, LANTERN_TURN), LANTERN_OBJ['kasa'][1]))
    return things


STREWN_EACH = float(mm(96)) ** 2  # on a thing that stands, a leaf for each 96 mm square


def strew(parts, name, R, shapes, looks, size, spots, feet, basin, many=1.):
    """Leaves or petals lying: on the ground at spots (x, z), and a few on each thing that stands, following its surface; some afloat."""
    xz = np.concatenate(spots)
    n = len(xz)
    y = ground_height(xz[:, 0], xz[:, 1], feet) + R.uniform(12, 26, n)
    leaves = Leaves(shapes)
    normal = np.stack([R.normal(0, .24, n), np.ones(n), R.normal(0, .24, n)], -1)
    patch = noise(xz[:, 0] / 500, xz[:, 1] / 400, 63, 3) + R.normal(0, .12, n)
    color = np.clip(((patch - .28) / .44 * len(looks)).astype(int), 0, len(looks) - 1)
    leaves.put(R, color, place(xz[:, 0], y, xz[:, 1]), normal, mm(size * R.uniform(.65, 1.1, n)))
    stone, water = basin['hachi'], basin['mizu']
    for V, F in things_of_the_garden(stone) + [water]:
        lo, hi = V.min(0), V.max(0)
        m = int(np.clip(many * (hi[0] - lo[0]) * (hi[2] - lo[2]) / STREWN_EACH, 3, 14 * many))
        if V is water[0]:
            m = int(3 * many)  # afloat
        x, z = R.uniform(lo[0], hi[0], m), R.uniform(lo[2], hi[2], m)
        y, normal, on = upon([(V, F)])(x, z)
        on &= (y >= (lo[1] + hi[1]) / 2 - float(mm(1))) & (normal[:, 1] > .7)  # the upper half; all of what is flat
        if on.any():
            P = np.stack([x, y + float(mm(1 if V is water[0] else 4)), z], -1)[on]
            leaves.put(R, R.integers(0, len(looks), len(P)), P, normal[on], mm(size * R.uniform(.6, .95, len(P))))
    leaves.add(parts, name, looks)


def red_leaves_lying(R, feet):
    """敷き紅葉: thick under the boughs, gathered in drifts and at the feet of things, thinning away."""
    spots, (x0, x1, z0, z1) = [], ground_in_view()
    for px, py, pz, radius in PADS:  # under the tree: drifts of a few to a few dozen
        for _ in range(int(radius / 10)):
            c = R.normal((px + MAPLE_AT[0] - 200, pz + MAPLE_AT[1] + 150), radius * .75)
            spots.append(c + R.normal(0, R.uniform(45, 150), (int(R.gamma(1.6, 9)) + 2, 2)))
    for sx, sz, wide, deep in feet:  # banked against what stands
        a, r = R.uniform(0, 6.283, 60), R.normal(1.15, .2, 60)
        spots.append(np.stack([sx + np.cos(a) * wide / 2 * r, sz + np.sin(a) * deep / 2 * r], -1))
    for _ in range(250):  # far from the tree, a few at a time
        spots.append(R.uniform((x0, z0), (x1, z1)) + R.normal(0, 90, (int(R.integers(1, 5)), 2)))
    return spots


def petals_lying(R, feet):
    """花びら as the wind leaves them: in drifts in the hollows of the moss and against the windward side of what stands, few elsewhere."""
    spots, (x0, x1, z0, z1) = [], ground_in_view()
    c = R.uniform((x0, z0), (x1, z1), (2600, 2))  # places tried
    low = ground_height(c[:, 0], c[:, 1], feet)
    for p in c[np.argsort(low)][:240]:  # the deepest places
        stretch = R.uniform(1.6, 3.2)  # drawn out the way the wind goes
        spots.append(p + R.normal(0, (55 * stretch, 45), (int(R.gamma(1.5, 26)) + 4, 2)))
    for sx, sz, wide, deep in feet:  # the wind comes from the left: its side of each foot
        a, r = R.normal(3.14, .7, 500), R.normal(1.12, .12, 500)
        spots.append(np.stack([sx + np.cos(a) * wide / 2 * r, sz + np.sin(a) * deep / 2 * r], -1))
    spots.append(R.uniform((x0, z0), (x1, z1), (900, 2)))  # single ones
    return spots


def moss_picture(dark, bright, brown, seed=3):
    """スギゴケ: a dense upright pile, patched dark and brownish, with yellower cushions here and there."""
    n = 1024
    u, v = np.meshgrid(np.arange(n) / n, np.arange(n) / n)
    du, dv = noise(u * 9, v * 9, seed + 3, 3) - .5, noise(u * 9 + 11, v * 9 + 4, seed + 4, 3) - .5  # bends the patches out of the noise's grid
    broad, mid, fine = noise(u * 5 + 2.5 * du, v * 5 + 2.5 * dv, seed, 4), noise(u * 17 + 7 + 4 * du, v * 17 + 3 + 4 * dv, seed + 1, 3), noise(u * 64 + 1, v * 64 + 5, seed + 2, 2)
    a = np.array(dark) + (np.array(brown) - dark) * BL.smooth(.55, .75, mid)[..., None]
    a = a + (np.array(bright) - a) * BL.smooth(.55, .72, broad)[..., None]
    grain = np.random.default_rng(seed).random((n, n))
    grain = (grain + np.roll(grain, 1, 0) + np.roll(grain, 1, 1)) / 3
    return a * (1 + .9 * (grain - .5) + .45 * (fine - .5))[..., None]


def moss(dark, bright, brown):
    return two({'type': 'principled', 'base_color': picture(moss_picture(dark, bright, brown), 'mirror'),  # mirrored: the tile has no seam
                'roughness': .92, 'specular': .1})


def tufts(parts, feet, look, seed=31):
    """The pile of the moss where the window shows it: a close stand of short blades, even as a velvet, swelling a little in cushions."""
    R = np.random.default_rng(seed)
    n = 260000
    x0, x1, z0, z1 = ground_in_view()
    x, z = R.uniform(x0, x1, n), R.uniform(z0, z1, n)
    lump = noise(x / 260, z / 260, seed, 3)
    y = ground_height(x, z, feet) - 3 + 14 * BL.smooth(.55, .8, lump)
    high = R.uniform(9, 15, n)
    wide = R.uniform(7, 11, n)
    turn = R.uniform(0, 6.283, n)
    V = [np.stack([x + np.cos(turn + k * 2.094) * wide, y, z + np.sin(turn + k * 2.094) * wide], -1) for k in range(3)]
    V.append(np.stack([x + R.normal(0, 4, n), y + high, z + R.normal(0, 4, n)], -1))
    V = np.stack(V, 1).reshape(-1, 3)
    F = (np.array([[0, 3, 1], [1, 3, 2], [2, 3, 0]])[None] + 4 * np.arange(n)[:, None, None]).reshape(-1, 3)
    uv = np.stack([V[:, 0] / MOSS_TILE, V[:, 2] / MOSS_TILE], -1)
    add(parts, 'tufts', place(V[:, 0], V[:, 1], V[:, 2]), F, look, uv)


SATSUKI_LONG = 22., 40.  # mm, a leaf of the clipped bushes
SATSUKI = 16000          # of them on a bush, which covers it


def foliage(parts, colors, seed=41, snowed=False):
    """The clipped bushes' small leaves (サツキ), over their domes, so no bush is a smooth ball. snowed: none where the snow lies."""
    R = np.random.default_rng(seed)
    looks = [leaf_look(c, .5) for c in colors]
    leaves = Leaves(leaf_shapes(12, lobes=(3,), kinds=4))
    for i, (sx, sz, wide, high) in enumerate(SHRUBS):
        n = SATSUKI
        a, h = R.uniform(0, 6.283, n), R.uniform(0, 1, n)
        t = np.arccos(h)
        D = np.stack([np.sin(t) * np.cos(a), np.cos(t), np.sin(t) * np.sin(a)], -1)
        swell, size, around = bush_shape(D, wide, high, BUSH_SEED + i)
        P = D * (swell + R.uniform(0, .09, n))[:, None] * size + (sx, 0, sz)
        normal = D / size * 400 + R.normal(0, .8, (n, 3))
        out = snow_lies(D, BUSH_SEED + i, around) < R.uniform(.1, .5, n) if snowed else np.ones(n, bool)
        leaves.put(R, R.integers(0, len(looks), n)[out], place(*P[out].T), normal[out], mm(R.uniform(*SATSUKI_LONG, n))[out])
    leaves.add(parts, 'satsuki', looks)


def cherry_beyond(parts):
    """A neighbour's cherry in full flower among the trees behind the fence, where its petals come from (out of focus: air())."""
    R = np.random.default_rng(67)
    leaves = Leaves(petal_shapes(4))
    looks = [leaf_look(c, .8) for c in ((.62, .47, .48), (.72, .62, .62), (.50, .34, .36))]
    for k in range(70):
        middle = R.normal((1100, 2700, -6900), (900, 500, 450))
        at = middle + R.normal(0, (260, 170, 220), (420, 3))
        normal = R.normal(0, 1, (420, 3)) + (0, 1, .5)
        leaves.put(R, np.full(420, int(R.integers(0, 3))), place(at[:, 0], at[:, 1], at[:, 2]), normal, mm(R.uniform(90, 150, 420)))
    leaves.add(parts, 'sakura', looks)


MOSS_TILE = 2600.  # real mm one tile of the moss picture covers
# 紅葉 of late November: one tree going from green through yellow and orange to red in patches. Deep, not bright.
AUTUMN = [(.13, .16, .040), (.42, .28, .045), (.46, .155, .030), (.34, .055, .022), (.19, .030, .020)]
FALLEN = [(.24, .155, .045), (.26, .095, .028), (.21, .048, .024), (.11, .034, .020), (.12, .068, .032)]
AOKAEDE = [(.075, .15, .040), (.11, .20, .045), (.055, .115, .038), (.14, .22, .055)]   # 青楓
SHINME = [(.24, .31, .075), (.30, .36, .095), (.18, .25, .065), (.27, .17, .065)]       # 新緑, some still bronze
PETALS = [(.66, .52, .52), (.74, .66, .65), (.62, .43, .45)]
PETAL_LONG = 15.  # mm


def dress_autumn(parts, feet):
    tops = chozubachi(parts)
    maple(parts, **SEASONS['autumn']['tree']())
    foliage(parts, ((.035, .06, .03), (.055, .082, .036), (.075, .085, .038)))
    tufts(parts, feet, SEASONS['autumn']['ground'])
    R = np.random.default_rng(23)
    strew(parts, 'fallen', R, leaf_shapes(8), [leaf_look(c, .3) for c in FALLEN], LEAF_LONG * .9, red_leaves_lying(R, feet), feet, tops)


def dress_summer(parts, feet):
    tops = chozubachi(parts)
    maple(parts, **SEASONS['summer']['tree']())
    foliage(parts, ((.035, .07, .030), (.060, .10, .036), (.085, .12, .042)))
    tufts(parts, feet, SEASONS['summer']['ground'])


def dress_spring(parts, feet):
    tops = chozubachi(parts)
    maple(parts, **SEASONS['spring']['tree']())
    foliage(parts, ((.040, .068, .030), (.070, .10, .038), (.11, .14, .046)))
    tufts(parts, feet, SEASONS['spring']['ground'])
    R = np.random.default_rng(29)
    strew(parts, 'petals', R, petal_shapes(2), [leaf_look(c, .6) for c in PETALS], PETAL_LONG, petals_lying(R, feet), feet, tops, many=2.5)
    cherry_beyond(parts)


def dress_winter(parts, feet):
    snow = SEASONS['winter']['snow']
    chozubachi(parts, water=(.10, .11, .12), snow=snow)  # the water lies dark in the snow
    foliage(parts, ((.026, .042, .024), (.040, .054, .028), (.062, .040, .026)), snowed=True)  # some leaves go bronze in the cold
    maple(parts, **SEASONS['winter']['tree']())


# By night the moss throws back a tenth of what snow does, and winter's moon leaves it black: the three green seasons give the eye some back.
MOSS_NIGHT = {'moon_elevation': 50., 'moon': (.42, .56, .80), 'night_sky': (.022, .033, .058), 'lamp': 19.}
SEASONS['winter'].update(dress=dress_winter, tree=lambda: dict(snow=_snow))
SEASONS['autumn'] = {
    'ground': moss((.034, .054, .022), (.105, .125, .036), (.075, .058, .027)), 'ground_mean': (.072, .087, .030), 'ground_tile': MOSS_TILE, 'snow': None,
    'leaf': diffuse((.022, .040, .024)),
    'wood': dict(leaf=(.030, .050, .030), others=((.16, (.22, .13, .030)), (.16, (.20, .055, .022)), (.10, (.12, .11, .035)))),
    'sun': (12.5, 9.0, 5.2), 'haze': .35,   # late November noon: low, warm, the air clear
    'day_sky': (.2, .27, .42), **MOSS_NIGHT, 'tree': lambda: dict(looks=[leaf_look(c) for c in AUTUMN], density=1.7), 'dress': dress_autumn,
}
SEASONS['summer'] = {
    'ground': moss((.030, .060, .022), (.085, .135, .034), (.050, .058, .024)), 'ground_mean': (.058, .093, .028), 'ground_tile': MOSS_TILE, 'snow': None,
    'leaf': diffuse((.020, .048, .022)),
    'wood': dict(leaf=(.026, .058, .028), others=((.35, (.050, .098, .034)),)),
    'sun': (10.5, 10.0, 8.6), 'haze': .2,      # late July: high and hard, the air a little damp
    'day_sky': (.30, .36, .46), **MOSS_NIGHT, 'tree': lambda: dict(looks=[leaf_look(c, 1.35) for c in AOKAEDE], density=2.1), 'dress': dress_summer,
}
SEASONS['spring'] = {
    'ground': moss((.040, .064, .024), (.120, .150, .040), (.072, .064, .028)), 'ground_mean': (.080, .105, .032), 'ground_tile': MOSS_TILE, 'snow': None,
    'leaf': diffuse((.028, .050, .024)),
    'wood': dict(leaf=(.034, .056, .032), others=((.40, (.095, .14, .045)), (.10, (.13, .10, .075)))),
    'sun': (9.4, 8.3, 6.8), 'haze': .3,     # early April: soft, a little veiled
    'day_sky': (.30, .36, .48), **MOSS_NIGHT, 'tree': lambda: dict(looks=[leaf_look(c, 1.35) for c in SHINME], density=.6, size=.68, hang=.6), 'dress': dress_spring,
}


LAMP_COLOR, LAMP_RADIUS = np.array((1., .56, .22)), 60.  # radius in real mm of the garden


# ---- light
CLOUD = np.array((.262, .267, .282))
# Zenith optical depth at (610, 550, 450) nm for clear sky (Rayleigh, aerosol, ozone).
TAU = np.array((.24, .34, .56))
# Kasten & Young (1989) relative optical air mass constants for elevation h in degrees.
AIRMASS_A, AIRMASS_B, AIRMASS_C = .50572, 6.07995, -1.6364


def air_mass(deg):
    """Relative optical air mass at elevation `deg` (Kasten & Young 1989)."""
    return 1. / (math.sin(math.radians(deg)) + AIRMASS_A * (deg + AIRMASS_B) ** AIRMASS_C)


def transmittance(deg):
    """Clear-sky atmospheric transmittance per RGB channel at elevation `deg`."""
    return np.exp(-TAU * air_mass(deg))


def sky_of(season, light, slot):
    """Pictured sky entry ({toward, azimuth, elevation}) for this shot from room-sky.js, or None when no moon is up."""
    return SITE['skies'][season]['day' if light == 'day' else 'night'][slot]


# Of the sky of a moonlit night, what is left with no moon up. A full moon at 45 degrees lights a clear sky by about 6.6 mcd/m2 (Krisciunas and Schaefer, 1991); a town's own
# sky is taken for 4 (18.5 mag/arcsec2, a guess: no figure for Kyoto was found).
MOONLESS_SKY = .4


def sky_factors(season, light, slot):
    """(beam scale per RGB channel, sky scale) relative to noon (day) or moon_elevation (night)."""
    info = sky_of(season, light, slot)
    if info is None:
        return np.zeros(3), MOONLESS_SKY
    deg = info['elevation']
    if light == 'day':
        ref = sky_of(season, 'day', STEADY['day'])['elevation']
        scatter = lambda d: math.sin(math.radians(d)) * (1. - float(LUMA @ transmittance(d)))
        return transmittance(deg) / transmittance(ref), scatter(deg) / scatter(ref)
    return transmittance(deg) / transmittance(SEASONS[season]['moon_elevation']), 1.


def heading(season, light, slot):
    """Unit ground vector (x, z) toward the sun or moon for this slot, or None when no moon is up."""
    info = sky_of(season, light, slot)
    if info is None:
        return None
    x, _, z = info['toward']
    return np.array((x, z)) / math.hypot(x, z)


# CIE S 011 / ISO 15469, sky type 11, white-blue with a distinct solar corona: a, b (from zenith to horizon) and c, d, e (toward the sun).
SKY_SHAPE = (-1., -.55, 10., -3., .45)
SKY_PIXELS = 256                          # from zenith to nadir


@functools.lru_cache(maxsize=None)
def sky_dome(season, light, slot):
    """The sky all round, thin cloud: brighter low down and round the sun or the moon, there in the colour of its beam. (the picture of it, as Mitsuba's
    envmap has it, even under the horizon; the even sky that lies on level ground as this one does). It is as bright as SEASONS and the hour say; by day
    the cloud itself is without the blue of the season's sky (the user's choice of 2026-12-26)."""
    spec, day, info = SEASONS[season], light == 'day', sky_of(season, light, slot)
    beam_scale, sky_scale = sky_factors(season, light, slot)
    sky = np.array(spec['day_sky' if day else 'night_sky']) * sky_scale * (1. if day else candle_on_sheet())
    cloud = CLOUD * (LUMA @ sky) / (LUMA @ CLOUD) if day else sky
    a, b, c, d, e = SKY_SHAPE
    down, round_ = (np.arange(SKY_PIXELS) + .5) / SKY_PIXELS * np.pi, (np.arange(2 * SKY_PIXELS) + .5) / SKY_PIXELS * np.pi
    way = np.stack(np.broadcast_arrays(np.sin(down)[:, None] * np.sin(round_), np.cos(down)[:, None], -np.sin(down)[:, None] * np.cos(round_)), -1)
    low, high = 1 + a * np.exp(b / np.maximum(way[..., 1], 1e-3)), way[..., 1] > 0
    dome = low[..., None] * cloud
    if info:
        beam, off = np.array(spec['sun' if day else 'moon']) * beam_scale, np.arccos(np.clip(way @ np.asarray(info['toward']), -1, 1))
        glow = np.maximum(c * (np.exp(d * off) - math.exp(d * np.pi / 2)) + e * np.cos(off) ** 2, 0)
        dome = dome + (low * glow)[..., None] * beam * (LUMA @ cloud) / (LUMA @ beam)
    level = (np.maximum(way[..., 1], 0) * np.sin(down)[:, None])[..., None]  # what each part gives level ground
    even = (dome * level).sum((0, 1)) / level.sum()
    dome, even = dome * (LUMA @ cloud) / (LUMA @ even), even * (LUMA @ cloud) / (LUMA @ even)
    dome[~high] = even
    return dome.astype(np.float32), even


def weather(season, light, slot):
    """What all that stands outdoors is lit by for this slot, the garden, the shoji and what the window looks out on alike: the sky's radiance,
    the irradiance of sun or moon on what faces it, its elevation (radians), and the radiance of the ground under both. The sky is sky_dome's, as if
    it were even. For 'none', beam irradiance is zero."""
    spec, day = SEASONS[season], light == 'day'
    beam_scale, _ = sky_factors(season, light, slot)
    info = sky_of(season, light, slot)
    _, sky = sky_dome(season, light, slot)
    sun = np.array(spec['sun' if day else 'moon']) * beam_scale
    sun = sun * (1. if day else candle_on_sheet())
    high = math.radians(info['elevation']) if info else 0.
    return sky, sun, high, np.array(spec['ground_mean']) * (sun * math.sin(high) + np.pi * sky) / np.pi


def house():
    """The rest of the house the study is in: what keeps the sun and the moon behind it, and some of the sky, off the garden. Open to the front, where the
    window is and nothing is seen; black, for what it throws back is not worked out."""
    eave, ridge = EAVE_HIGH, EAVE_HIGH + ROOF_RISE * (EAVE_OUT + RIDGE_BACK)  # mm over the desk
    x0, x1 = (mm(x + GARDEN_AT[0]) for x in GARDEN_ENDS)  # as long as the garden: its ends are never seen
    black, parts = diffuse((0., 0., 0.)), {}
    for name, (y0, z0), (y1, z1) in (('roof-front', (eave, -EAVE_OUT), (ridge, RIDGE_BACK)), ('roof-back', (ridge, RIDGE_BACK), (eave, 2 * RIDGE_BACK + EAVE_OUT)),
                                     ('wall', (-GARDEN_DROP, 2 * RIDGE_BACK), (eave, 2 * RIDGE_BACK))):
        V = [[x, DESK_Y + float(mm(y)), WINDOW_Z + float(mm(z))] for x, y, z in ((x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1))]
        add(parts, 'house-' + name, V, [[0, 1, 2], [0, 2, 3]], black)
    return parts


def key_window():
    """The high shoji: the middle of its paper (x, y, z), placed on the left wall so that the light it sends to the middle of the lid comes on the
    whole from ROOM.keyDir."""
    key = np.array(ROOM['keyDir']) / np.linalg.norm(ROOM['keyDir'])
    x, wide, high = float(mm(WALL_LEFT)), float(mm(KEY_WIDE)) * KEY_LEAVES, float(mm(KEY_HIGH))
    b, a = np.meshgrid((np.arange(40) + .5) / 40 - .5, (np.arange(40) + .5) / 40 - .5)

    def rays(y, z):
        to = np.stack([np.full_like(a, x), y + a * high, z + b * wide], -1)
        d = np.linalg.norm(to, axis=-1, keepdims=True)
        return to / d, -to[..., :1] / d ** 3 * wide * high / a.size

    y, z = x * key[1] / key[0], x * key[2] / key[0]
    for _ in range(60):
        way, solid = rays(y, z)
        way = (way * solid).sum((0, 1))
        y, z = y + .6 * x * (key[1] / key[0] - way[1] / way[0]), z + .6 * x * (key[2] / key[0] - way[2] / way[0])
    assert np.degrees(np.arccos(way @ key / np.linalg.norm(way))) < .1, 'the high shoji does not shine from ROOM.keyDir'
    assert y + high / 2 < DESK_Y + float(mm(CEILING)), 'the high shoji goes through the ceiling'

    return x, y, z


def closed_room(parts, season, light, slot=None):
    """Ceiling, mats and walls round the desk, the eaves, and the high shoji (key_window), lit from behind by the slot's weather: what
    falls on the outside of the left wall comes through its paper."""
    left, right, back, floor, ceiling = (float(mm(v)) for v in (WALL_LEFT, WALL_RIGHT, WALL_BACK, FLOOR, CEILING))
    floor, ceiling, near = DESK_Y + floor, DESK_Y + ceiling, WINDOW_Z - float(mm(22))
    earth, mats, boards, fusuma = (diffuse(c) for c in ((.34, .27, .17), (.556, .50, .292), (.43, .277, .152), (.625, .543, .394)))
    post, over = SHOIN['window']['open'][1] + float(mm(POST)) - 1, DESK_Y + float(mm(HEAD + HEAD_HIGH)) - 1

    def plane(name, a, b, c, look):
        """A wall from its corner a and the two beside it."""
        a, b, c = (np.array(v, float) for v in (a, b, c))
        add(parts, name, [a, b, b + c - a, c], [[0, 1, 2], [0, 2, 3]], look)

    plane('mats', (left, floor, near), (left, floor, back), (right, floor, near), mats)
    plane('ceiling', (left, ceiling, near), (right, ceiling, near), (left, ceiling, back), boards)
    plane('wall-left', (left, floor, near), (left, ceiling, near), (left, floor, back), earth)
    plane('wall-right', (right, floor, near), (right, floor, back), (right, ceiling, near), earth)
    plane('wall-back', (left, floor, back), (left, ceiling, back), (right, floor, back), fusuma)
    plane('wall-over', (left, over, near), (right, over, near), (left, ceiling, near), earth)
    plane('wall-beside', (post, floor, near), (right, floor, near), (post, over, near), earth)
    plane('wall-under', (left, floor, near), (post, floor, near), (left, DESK_Y - 1, near), earth)
    out, high = float(mm(EAVE_OUT)), DESK_Y + float(mm(EAVE_HIGH))
    plane('eaves', (left - out, high, near), (right + out, high, near), (left - out, high, near - out), boards)

    x, y, z = key_window()
    slot = slot or STEADY['day' if light == 'day' else 'night']
    sky, sun, elevation, ground = weather(season, light, slot)
    way = heading(season, light, slot)
    toward = max(-way[0], 0) if way is not None else 0.  # how squarely the left wall has sun or moon
    glow = PAPER_THROUGH * PAPER_TINT * (sun * np.cos(elevation) * toward + np.pi / 2 * (sky + ground)) / np.pi
    leaf, tall, bar, thick = (float(mm(v)) for v in (KEY_WIDE, KEY_HIGH, KUMIKO, STILE))
    foot, wide = y - tall / 2, leaf * KEY_LEAVES
    plane('key-paper', (x + 1, foot, z - wide / 2), (x + 1, foot + tall, z - wide / 2), (x + 1, foot, z + wide / 2), diffuse(PAPER_BACK * PAPER_TINT))
    parts['key-paper']['emitter'] = {'type': 'area', 'radiance': rgb(glow)}
    # Its frame and lattice, made lying along the window and turned to stand on the left wall: along it, up, and out into the room.
    sticks = []
    for i in range(KEY_LEAVES):
        a = -z - wide / 2 + i * leaf
        sticks += [(e - thick / 2, foot, 1., e + thick / 2, foot + tall, thick) for e in (a + thick / 2, a + leaf - thick / 2)]
        sticks += [(a + thick, e - thick / 2, 1., a + leaf - thick, e + thick / 2, thick * .9) for e in (foot + thick / 2, foot + tall - thick / 2)]
        sticks += [(e - bar / 2, foot + thick, 1., e + bar / 2, foot + tall - thick, bar) for e in a + leaf * np.arange(1, KEY_CELLS[0]) / KEY_CELLS[0]]
        sticks += [(a + thick, e - bar / 2, 1., a + leaf - thick, e + bar / 2, bar * .9) for e in foot + tall * np.arange(1, KEY_CELLS[1]) / KEY_CELLS[1]]
    timber(parts, 'key-lattice', sticks, diffuse((.13, .075, .04)), bar / 8)
    parts['key-lattice']['to_world'] = mi.ScalarTransform4f().translate([x + 1, 0, 0]).rotate([0, 1, 0], 90)


def parallel(season, light, slot, high, irradiance):
    """The sun or the moon out in the garden for this slot, as SUN_PARTS directions over its disc, so its shadows soften with their distance; empty for 'none'."""
    way = heading(season, light, slot)
    if way is None:
        return {}
    (x, z), lamps = way, {}
    for k in range(SUN_PARTS):
        r, a = np.radians(SUN_RADIUS) * math.sqrt((k + .5) / SUN_PARTS), k * 2.4
        up, aside = high + r * math.sin(a), r * math.cos(a) / math.cos(high)
        c, s_ = math.cos(aside), math.sin(aside)
        toward = ((x * c - z * s_) * math.cos(up), math.sin(up), (x * s_ + z * c) * math.cos(up))
        lamps[f'beam{k}'] = {'type': 'directional', 'direction': [float(-v) for v in toward], 'irradiance': rgb(np.asarray(irradiance) / SUN_PARTS)}
    return lamps


SUN_PARTS, SUN_RADIUS = 32, .27           # degrees: half the sun's width, and the moon's


def indoors(season, light, slot=None):
    """All that stands in the room for this slot."""
    slot = slot or STEADY['day' if light == 'day' else 'night']
    parts = {}
    desk(parts); sheet_of_paper(parts, 'day' if light == 'day' else 'night'); window(parts); candlestick(parts); closed_room(parts, season, light, slot)
    return parts


def season_garden(season):
    """The season's garden with the house over it, and the lantern's fire: the same for every slot."""
    garden = {}
    fire = build_garden(garden, season)
    return {**garden, **house()}, fire


def outdoors(season, light, slot=None, garden_built=None):
    """The garden and what lights it and the room for this slot: the sky all round, sun or moon (absent for 'none'), and by night the stone lantern's fire."""
    slot = slot or STEADY['day' if light == 'day' else 'night']
    spec = SEASONS[season]
    garden, fire = garden_built or season_garden(season)
    _, sun, high, _ = weather(season, light, slot)
    lamps = {'all-round': {'type': 'envmap', 'bitmap': mi.Bitmap(sky_dome(season, light, slot)[0])}, **parallel(season, light, slot, high, sun)}
    if light != 'day':
        lamps['ember'] = {'type': 'sphere', 'center': list(map(float, fire)), 'radius': float(mm(LAMP_RADIUS)), 'emitter': {'type': 'area', 'radiance': rgb(LAMP_COLOR * spec['lamp'] * candle_on_sheet())}}
    return garden, lamps


def lit(season, light, alone=False, slot=None, built=None):
    """The room with the garden's light in it for this slot: (parts, lamps). What the picture, the box's panorama (bake-box-room.py) and its
    reference (tools/box-trace) are all traced from. alone: the night by the candle and nothing else. built: optional output of season_garden(season)."""
    slot = slot or STEADY['day' if light == 'day' else 'night']
    garden, lamps = outdoors(season, light, slot, built)
    parts = {**indoors(season, light, slot), **{'garden-' + k: v for k, v in garden.items()}}
    if light == 'night':
        lamps['flame'] = flame_light()
    if alone:
        parts['key-paper'] = {k: v for k, v in parts['key-paper'].items() if k != 'emitter'}
        lamps = {'flame': lamps['flame']}
    return parts, lamps


def scenes(season, light, slot=None, built=None):
    """The room and the garden's light in it; the garden alone; the meshes of both; and what the first is made of."""
    slot = slot or STEADY['day' if light == 'day' else 'night']
    built = built if built is not None else season_garden(season)
    parts, lamps = lit(season, light, slot=slot, built=built)
    garden, sky = outdoors(season, light, slot, built)
    inside = {k: v for k, v in parts.items() if not k.startswith('garden-')}
    return mi.load_dict({'type': 'scene', **lamps, **parts}), mi.load_dict({'type': 'scene', **sky, **garden}), (inside, garden), (parts, lamps)


def trace(scene, cam, spp, per=64, label='', bare=False, integrator=None):
    """bare: without the lamps themselves, which light what is seen but are not seen."""
    per = min(per, math.ceil(spp / 3))  # at least three passes, or the specks cannot be told
    sizes = [min(per, spp - k) for k in range(0, spp, per)]
    integrator = mi.load_dict({**(integrator or {'type': 'path', 'max_depth': DEPTH}), 'hide_emitters': bare})
    passes = np.stack([np.array(mi.render(scene, sensor=cam, integrator=integrator, spp=n, seed=k))[..., :3] for k, n in enumerate(sizes)])
    raw = np.average(passes, 0, sizes)
    total = np.average(np.minimum(passes, FIREFLY * np.median(passes, 0)), 0, sizes)
    cut = 1 - float((total @ LUMA).sum()) / max(float((raw @ LUMA).sum()), 1e-12)
    print(f'firefly{f" ({label})" if label else ""}: {cut * 100:.2f}% cut', flush=True)
    # The denoiser is told what is a pattern in the things themselves (their own colour, and which way they face), or it wipes it off with the noise.
    told = np.array(mi.render(scene, sensor=cam, integrator=mi.load_dict({'type': 'aov', 'aovs': 'colour:albedo,facing:sh_normal'}), spp=TOLD_SPP))[..., -6:].astype(np.float32)
    clean = mi.OptixDenoiser(input_size=[total.shape[1], total.shape[0]], albedo=True, normals=True)
    return np.array(clean(mi.TensorXf(total.astype(np.float32)), albedo=mi.TensorXf(np.clip(told[..., :3], 0, 1)), normals=mi.TensorXf(told[..., 3:])))


TOLD_SPP = 64


def seen_through(season_parts, layout):
    """For each pixel: the share in which the camera sees the garden past the room, how far out what the seated eye sees there stands (mm in the
    garden's frame, whether or not the room hides it), and the share in which it sees shoji paper."""
    parts, garden = season_parts
    room, outside, paper_only = [mi.load_dict({'type': 'scene', **p}) for p in (parts, garden, {k: v for k, v in parts.items() if k.startswith('shoji') and k.endswith('paper')})]
    w, h = pixels(layout); ref = SITE['ref'][layout]; n = MASK_SAMPLES
    corner, across, down = on_window(layout)
    rows = []
    for top in range(0, h, 128):
        c, r = np.meshgrid((np.arange(w * n) + .5) / (w * n), (np.arange(top * n, min(top + 128, h) * n) + .5) / (h * n))
        O = (middle(layout) - VIEW * CAMERA_BACK + ((c - .5) * ref['w'])[..., None] * RIGHT + ((.5 - r) * ref['h'])[..., None] * UP).reshape(-1, 3).astype(np.float32)
        ray = mi.Ray3f(mi.Point3f(*O.T), mi.Vector3f(*[float(v) for v in VIEW]))
        t_in, t_paper = (np.where(np.array(si.is_valid()), np.array(si.t), np.inf) for si in (s.ray_intersect(ray) for s in (room, paper_only)))
        out = ~np.isfinite(t_in)
        P = (corner + c[..., None] * across + r[..., None] * down).reshape(-1, 3)
        D = P - SEAT; D /= np.linalg.norm(D, axis=1)[:, None]
        seen = outside.ray_intersect(mi.Ray3f(mi.Point3f(*P.T.astype(np.float32)), mi.Vector3f(*D.T.astype(np.float32))))
        far = (WINDOW_Z - np.nan_to_num(np.array(seen.p)[2])) * MM + GARDEN_AT[1]
        depth = np.where(np.array(seen.is_valid()), far, WOOD_BEHIND * 2 - FENCE_Z)  # past the wood there is still the garden's sky
        paper = (t_paper <= t_in + .01) & ~out
        share = lambda a: a.reshape(-1, n, w, n).mean((1, 3))
        rows.append(np.stack([share(out), share(depth), share(paper)], -1))
    return np.concatenate(rows).astype(np.float32)


# ---- tone
srgb = lambda c: np.where(c <= .0031308, 12.92 * c, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)


unsrgb = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)


def logarithm(bend, white):
    """The scale s of the curve's logarithm, with which it reaches 1 at `white`."""
    foot, slope = bend / (1 + SHOULDER * bend), (1 + SHOULDER * bend) ** -2
    lo, hi = 1e-6, 1e6
    for _ in range(80):
        s = math.sqrt(lo * hi)
        lo, hi = (s, hi) if slope * s * math.log1p((white - bend) / s) < 1 - foot else (lo, s)
    return s


def tone(c, exposure, bend, white):
    """Linear light to what the browser shows, the same curve for every pixel, then sRGB: x / (1 + SHOULDER x) up to `bend` (exposed light); from there
    a logarithm that leaves it at the same slope and reaches 1 at `white`. KEEP_HUE of it on the brightest channel, the rest on each channel by
    itself, as film and sensors have it. room-env.js kyotoShown is the same."""
    c = np.maximum(c * exposure, 0)
    s, foot, slope = logarithm(bend, white), bend / (1 + SHOULDER * bend), (1 + SHOULDER * bend) ** -2
    shown = lambda x: np.minimum(np.where(x <= bend, x / (1 + SHOULDER * x), foot + slope * s * np.log1p(np.maximum(x - bend, 0) / s)), 1)
    x = np.maximum(c.max(-1, keepdims=True), 1e-9)
    return np.clip(srgb(KEEP_HUE * c * shown(x) / x + (1 - KEEP_HUE) * shown(c)), 0, 1)


def glare(c, share):
    """Light that strays in the eye and the lens: `share` of what every point sends, spread round it as 1 / distance² (the shape of Stiles and
    Holladay's glare formula). Worked out on every fourth pixel."""
    k, (h, w) = 4, c.shape[:2]
    small = np.stack([np.asarray(Image.fromarray(c[..., i].astype(np.float32)).resize((w // k, h // k), Image.BOX)) for i in range(3)], -1)
    n, m = small.shape[:2]
    y, x = np.meshgrid(np.fft.fftfreq(2 * n) * 2 * n, np.fft.fftfreq(2 * m) * 2 * m, indexing='ij')
    spread = np.where(np.hypot(x, y) > m, 0, 1 / (x * x + y * y + 1.5 ** 2)); spread = np.fft.rfft2(spread / spread.sum())
    out = np.stack([np.fft.irfft2(np.fft.rfft2(small[..., i], (2 * n, 2 * m)) * spread, (2 * n, 2 * m))[:n, :m] for i in range(3)], -1)
    return (1 - share) * c + share * np.stack([np.asarray(Image.fromarray(out[..., i].astype(np.float32)).resize((w, h), Image.BICUBIC)) for i in range(3)], -1)
LUMA = np.array((.2126, .7152, .0722))


def sheet_middle(a, layout):
    """The mean over a patch at the middle of the sheet (the box is not in the picture)."""
    (cx, cz), h = SHOIN['sheet']['at'], 6
    c, r = (int(v) for v in project((cx, PAPER_Y, cz), layout))
    return a[r - h:r + h + 1, c - h:c + h + 1].reshape(-1, 3).mean(0)


BESIDE = 2.75                             # max ratio of sheet adaptation level to the surrounding indoor log-mean (tuned across 20 seasonal drafts)
INDOOR_MIDDLE = .6                        # middle share of the wide frame's width used to measure the indoor surround
INDOOR_GARDEN_MAX = .01                   # pixels with garden share below this count as indoors for adaptation


def sheet_level(a, layout):
    """How bright the eye settles at by day: the sheet's log-mean luminance, capped at BESIDE times the indoor surround's log-mean (middle
    INDOOR_MIDDLE of the frame, pixels with garden share < INDOOR_GARDEN_MAX), so full sun on the paper does not crush the room black."""
    room = a[..., :3]
    (cx, cz), (hw, hh) = SHOIN['sheet']['at'], SHOIN['sheet']['half']
    x, z = np.meshgrid(cx + hw * np.linspace(-.9, .9, 60), cz + hh * np.linspace(-.9, .9, 60))
    c, r = project(np.stack([x, np.full_like(x, PAPER_Y), z], -1), layout)
    in_it = (c >= 0) & (c < a.shape[1]) & (r >= 0) & (r < a.shape[0])
    sheet = float(np.exp(np.log(np.maximum(room[r[in_it].astype(int), c[in_it].astype(int)] @ LUMA, 1e-7)).mean()))
    w = a.shape[1]
    x0, x1 = round(w * (1 - INDOOR_MIDDLE) / 2), round(w * (1 + INDOOR_MIDDLE) / 2)
    inside = a[:, x0:x1, 6] < INDOOR_GARDEN_MAX
    surround = float(np.exp(np.log(np.maximum(room[:, x0:x1][inside] @ LUMA, 1e-7)).mean()))
    return min(sheet, BESIDE * surround)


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


def script_hash():
    return hashlib.sha256(b''.join(p.read_bytes() for p in (Path(__file__), Path(BL.__file__), ROOT / 'scripts/candle-flame.py'))).hexdigest()


def traced(season, light, slot, layout, check_script=True):
    path = WORK / f'{season}.{light}.{slot}.{layout}.npy'
    note = path.with_suffix('.json')
    meta = json.loads(note.read_text('utf8')) if note.exists() else {}
    if not path.exists() or meta.get('site') != SITE['digest'] or (check_script and meta.get('script') != script_hash()):
        sys.exit(f'bake {light}.{slot} first: {path} is missing or was traced from other numbers or another script')
    return np.load(path).astype(np.float32)


def exposure_for(season, time_of, slot, check_script=True):
    """One exposure per slot, shared by wide, tall, night and moon of that slot: by day from sheet_level (capped against the indoor surround);
    by night from the sheet's middle, as the candle's light is laid out round it."""
    # As a grey of its brightness: the light through the shoji is warm, and red would reach white before the paper is as bright as it should be.
    a = traced(season, time_of, slot, 'wide', check_script)
    x = np.full(3, sheet_level(a, 'wide') if time_of == 'day' else sheet_middle(a[..., :3], 'wide') @ LUMA)
    want = unsrgb(paper_target(time_of) / 255) @ LUMA
    lo, hi = 1e-3, 1e3
    for _ in range(40):
        e = math.sqrt(lo * hi)
        lo, hi = (e, hi) if unsrgb(tone(x, e, *CURVE[time_of])) @ LUMA < want else (lo, e)
    return float(e)


def air(a, season, light, slot, layout):
    """The garden set back: softer and more the colour of the lit air the farther it is, the wood behind the fence most. a: a picture's
    npy. Scaled to the slot's sky and sun/moon (for 'none', night sky only). The garden's pass is whole under the room, so nothing of the
    window bleeds into it; the wood is blurred only with itself, so it does not bleed over the fence."""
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
    # The lit air: the slot's sky radiance and what its sun or moon scatters alike all ways.
    beam_scale, sky_scale = sky_factors(season, light, slot)
    if light == 'day':
        lit_ = np.array(spec['day_sky']) * sky_scale + np.array(spec['sun']) * beam_scale / (4 * np.pi)
    else:
        lit_ = (np.array(spec['night_sky']) * sky_scale + np.array(spec['moon']) * beam_scale / (4 * np.pi)) * candle_on_sheet()
    haze = haze * spec.get('haze', 1.)  # the season's air: 1 is winter's
    return out * (1 - haze) + lit_ * AIR_LIGHT * haze


ADAPT_FROM, ADAPT_KEEP, ADAPT_WIDE = 2., .3, 77.  # times the brightness of white paper there; the share of the base's contrast left over that; plate units
ADAPT_EDGE = .02                          # a step in log10 brightness whose square is well over this is an edge, and the base keeps it sharp


def adapted(room, garden, white_there, paper, settled, layout):
    """The day's picture as an eye in the room has it, which takes in a dark room and a bright garden each at its own level, where one exposure burns
    the garden white. The light is not touched: this is how it is shown (docs/adr/0055). After Durand and Dorsey, Fast Bilateral Filtering for
    the Display of High-Dynamic-Range Images, 2002: log brightness is parted into a broad base, sharp at the edges (here by a guided filter), and
    the detail on it; the base is drawn together, the detail stays. Only what is broad and ADAPT_FROM times as bright as `settled`, the level the eye
    rests at (sheet_level), is, so the room itself and the dark are as they were. One set of numbers for every season and layout.
    An eye settles by the light in a place, not by how light the things there are, or moss would come out as bright as snow. Out of the window that
    light is known: white_there, what white paper sends in the garden, lying and standing toward the window, on the mean; so the garden goes down as one, by what is done to that white.
    room, garden: the light each sends to a pixel, its own share of it. paper: the light the middle of the sheet sends at noon, in the shade: it is taken for
    white, and comes out in the colour the page has it. The other hours are seen by the same white, so a morning is cool and an evening warm. By night there is no such white (it is already in ROOM.candle.color, and an eye never takes
    candlelight for it) and no brighter place to settle to, so the night's picture is the light as it is."""
    white = unsrgb(paper_target('day') / 255) / paper
    white = white * (LUMA @ paper) / (LUMA @ (white * paper))
    room, garden = room * white, garden * white
    small, r = 4, round(ADAPT_WIDE * SITE['ref'][layout]['texel'] / 4)
    h, w = room.shape[:2]
    down = lambda base: 10 ** (np.maximum(base, 0) * (ADAPT_KEEP - 1))
    level = np.log10(np.maximum(room @ LUMA, 1e-7) / settled / ADAPT_FROM).astype(np.float32)
    a = np.asarray(Image.fromarray(level).resize((w // small, h // small), Image.BOX), float)

    def mean(v):
        v = np.pad(v, r + 1, mode='edge').cumsum(0).cumsum(1); k = 2 * r + 1; n, m = a.shape
        return (v[k:k + n, k:k + m] - v[:n, k:k + m] - v[k:k + n, :m] + v[:n, :m]) / k ** 2

    m = mean(a); spread = mean(a * a) - m * m; slope = spread / (spread + ADAPT_EDGE)
    large = lambda v: np.asarray(Image.fromarray(v.astype(np.float32)).resize((w, h), Image.BICUBIC))
    base = large(mean(slope)) * level + large(mean(m - slope * m))
    return room * down(base)[..., None] + garden * down(np.log10(LUMA @ white_there / settled / ADAPT_FROM))


def noon_paper(season, check_script=True):
    """The light the middle of the sheet sends at noon: what the whole day's pictures, and the box's calibration (bake-box-room.py), take for white."""
    return sheet_middle(traced(season, 'day', STEADY['day'], 'wide', check_script)[..., :3], 'wide')


def eyes_light(season, light, slot, layout, check_script=True):
    """The light the picture is developed from for this slot: the room's and the garden's as the eye has them, and what strays in it; the npy; the exposure."""
    a = traced(season, light, slot, layout, check_script)
    time_of = 'day' if light == 'day' else 'night'
    exposure = exposure_for(season, time_of, slot, check_script)
    room, garden = np.maximum(a[..., :3], 0), air(a, season, light, slot, layout) * a[..., 6:7]  # the room's pass is already its own share of the pixel
    linear = room + garden
    if time_of == 'day':
        wide = traced(season, 'day', slot, 'wide', check_script)
        sky, sun, high, ground = weather(season, light, slot)
        way = heading(season, light, slot)
        lying = sun * math.sin(high) + np.pi * sky
        standing = sun * math.cos(high) * (max(way[1], 0) if way is not None else 0.) + np.pi / 2 * (sky + ground)
        linear = adapted(room, garden, (lying + standing) / 2 / np.pi, noon_paper(season, check_script), sheet_level(wide, 'wide'), layout)
    if light != 'night':
        return glare(linear, GLARE[time_of]), a, exposure
    # The flame strays too, all round it, though it is not in this picture itself. How it is shaped does not matter to that, only how much light it is.
    lit_, k = linear.copy(), SITE['ref'][layout]['texel']
    c, r = (int(v) for v in project(ROOM['candle']['at'], layout))
    lit_[r - 40:r + 24, c - 8:c + 8] += CANDELA * k * k / (64 * 16) * np.array(ROOM['candle']['color'])
    return (1 - GLARE['night']) * linear + glare(lit_, GLARE['night']) - (1 - GLARE['night']) * lit_, a, exposure


def shown_as(season, light, slot, layout, check_script=True):
    linear, a, exposure = eyes_light(season, light, slot, layout, check_script)
    return tone(linear, exposure, *CURVE['day' if light == 'day' else 'night']), a, exposure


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


def develop(season, light, slot, layout, facts, check_script=True):
    shown, a, exposure = shown_as(season, light, slot, layout, check_script)
    im = Image.fromarray((shown * 255 + .5).astype(np.uint8))
    if light == 'moon':
        im = im.resize((round(im.width * MOON_SCALE), round(im.height * MOON_SCALE)), Image.LANCZOS)
    path = OUT / f'{season}.{light}.{slot}.{layout}.avif'
    replace(path, lambda to: im.save(to, 'AVIF', quality=AVIF_QUALITY, speed=4, advanced=KEEP_FIBRES))
    at = sheet_middle(shown, layout) * 255
    saved = np.asarray(Image.open(path).convert('RGB'), float)
    if light == 'moon':
        saved = np.asarray(Image.fromarray(saved.astype(np.uint8)).resize(pixels(layout), Image.BILINEAR), float)
    garden, paper = a[..., 6] > .99, a[..., 8] > .99
    key = f'{season}.{light}.{slot}.{layout}'
    facts[key] = {'size': im.size, 'bytes': path.stat().st_size, 'exposure': round(exposure, 4),
                  'sheet_rgb': [round(float(v)) for v in at], 'site_rgb': [round(float(v)) for v in paper_target('day' if light == 'day' else 'night')],
                  'garden_white_share': round(float((saved[garden].min(-1) >= 250).mean()), 4), 'garden_median_rgb': [int(v) for v in np.median(saved[garden], 0)],
                  'shoji_paper_max': int(saved[paper].max()), 'shoji_paper_p999': int(np.percentile(saved[paper].max(-1), 99.9))}
    print(season, light, slot, layout, facts[key], flush=True)


def crops(season):
    """What a desktop shows of the steady wide pictures (<season>-desktop-*.png), and the garden at the picture's own size (<season>-garden-*.png)."""
    view, texel = SITE['desktop'], SITE['ref']['wide']['texel']
    (left, top), (right, bottom) = (project(TARGET + RIGHT * u + UP * v, 'wide') for u, v in ((view['left'], view['top']), (view['right'], view['bottom'])))
    c = project(through_window(place(LANTERN[0], 500, LANTERN[1])), 'wide')[0]  # the garden crop is round the lantern
    for light in ('day', 'night'):
        im = Image.open(OUT / f'{season}.{light}.{STEADY[light]}.wide.avif').convert('RGB')
        im.crop((int(left), int(top), int(right), int(bottom))).save(WORK / f'{season}-desktop-{light}.png')
        im.crop((int(c - 336 * texel), int(top), int(c + 496 * texel), int(top + 352 * texel))).save(WORK / f'{season}-garden-{light}.png')


def contact_sheet(season):
    shots = [(light, slot) for light, slot in ALL_SHOTS if any((OUT / f'{season}.{light}.{slot}.{l}.avif').exists() for l in LAYOUTS)]
    if not shots:
        return
    cell_w, label = 640, 22
    rows = [round((cell_w - 8) * pixels(l)[1] / pixels(l)[0]) for l in LAYOUTS]
    out = Image.new('RGB', (cell_w * len(shots), sum(rows) + label * len(rows)), (128, 0, 128))
    draw = ImageDraw.Draw(out)
    for i, (light, slot) in enumerate(shots):
        for j, layout in enumerate(LAYOUTS):
            path = OUT / f'{season}.{light}.{slot}.{layout}.avif'
            if path.exists():
                im = Image.open(path).convert('RGB'); im = im.resize((cell_w - 8, rows[j]), Image.LANCZOS)
                top = sum(rows[:j]) + label * j
                out.paste(im, (i * cell_w + 4, top + label))
                draw.text((i * cell_w + 6, top + 6), path.name, fill=(255, 255, 255))
    out.save(WORK / f'{season}-sheet.png')


BARE_PAD = 4  # pixels of albedo bled into empty areas so lossy AVIF does not pull black across a hard-cut edge


INSIDE = {'twosided': 'b', 'bumpmap': 'bsdf', 'blendbsdf': 'a'}  # where a material that wraps others keeps the one whose colour it has


def albedo_of(look):
    """Pure diffuse reflectance of an indoor material, with no light or gloss (for --bare)."""
    while look['type'] in INSIDE:
        look = look[INSIDE[look['type']]]
    if look['type'] == 'roughplastic':
        return {'type': 'diffuse', 'reflectance': look['diffuse_reflectance']}
    if look['type'] == 'diffuse':
        return look
    if look['type'] == 'principled':
        return {'type': 'diffuse', 'reflectance': look['base_color']}
    if look['type'] == 'principledthin':
        share = 1 - look.get('diff_trans', 0.) / 2  # front-side diffuse reflection share of thin shoji paper
        base = look['base_color']
        if base['type'] == 'bitmap':
            base = picture(np.array(base['bitmap'], float) * share, base.get('wrap_mode', 'clamp'))
        else:
            base = rgb(np.array(base['value'], float) * share)
        return {'type': 'diffuse', 'reflectance': base}
    raise ValueError(f'bare: unsupported BSDF {look["type"]}')


def layers_of(look):
    """{type: layer} of an indoor material, from the outside in."""
    layers = {look['type']: look}
    while look['type'] in INSIDE:
        look = look[INSIDE[look['type']]]; layers[look['type']] = look
    return layers


def finish_of(look):
    """What of an indoor material shines the same all over it, in the numbers a shader needs (--bare); {} for a matte one. ior: of its film; along, across, gain: the
    wood's fibres under it, their lobe along the grain and across it, and how much more colour they have than the wood (sawn). What changes over it: told_of."""
    layers = layers_of(look); coat, blend = layers.get('principled'), layers.get('blendbsdf')
    if not coat:
        return {}
    finish = {'ior': round(2 / (1 - math.sqrt(.08 * coat['specular'])) - 1, 4)}  # as Mitsuba reads it
    if blend:
        mean = lambda t: float(np.array(t['bitmap'], float).mean())
        fibres = blend['b']
        finish.update(along=fibres['alpha_u'], across=fibres['alpha_v'], gain=round(mean(fibres['specular_reflectance']) / mean(coat['base_color']), 4))
    return finish


def told_of(look, number):
    """A material that says what it is made of, for --bare: as red how rough its film is, as green the share its fibres have of it, as blue the number of its
    finish (over TOLD_MOST); in its own relief, so that its shading normal is the real one's."""
    layers = layers_of(look); coat, blend, relief = (layers.get(k) for k in ('principled', 'blendbsdf', 'bumpmap'))
    if not coat:
        return diffuse((0., 0., 0.))
    rough = np.array(coat['roughness']['bitmap'], float).squeeze()
    share = np.array(blend['weight']['bitmap'], float).squeeze() if blend else np.zeros_like(rough)
    return two({**relief, 'bsdf': {'type': 'diffuse', 'reflectance': picture(np.stack([rough, share, np.full_like(rough, number / TOLD_MOST)], -1))}})


TOLD_MOST = 10  # more finishes than there are


def two_sheets(color):
    """The colour of one sheet of shoji paper before another, as those of a leaf and the one slid behind it: what goes through the first comes back off the second, and so on."""
    back, through = PAPER_BACK * PAPER_TINT, PAPER_THROUGH * PAPER_TINT
    more = 1 + through ** 2 / (1 - back ** 2)
    return {**color, 'reflectance': picture(np.array(color['reflectance']['bitmap'], float) * more, color['reflectance']['wrap_mode'])}, back * more


def pad_albedo(albedo, valid, steps=BARE_PAD):
    """Bleeds valid albedo a few pixels into empty areas so lossy AVIF does not pull black across a hard-cut edge."""
    out, mask = albedo.copy(), valid.copy()
    for _ in range(steps):
        acc = np.zeros_like(out)
        cnt = np.zeros(mask.shape, np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            m = np.roll(mask, (dy, dx), (0, 1))
            if dy == 1:
                m[0, :] = False
            elif dy == -1:
                m[-1, :] = False
            if dx == 1:
                m[:, 0] = False
            elif dx == -1:
                m[:, -1] = False
            acc += np.roll(out, (dy, dx), (0, 1)) * m[..., None]
            cnt += m
        fill = ~mask & (cnt > 0)
        out[fill] = acc[fill] / cnt[fill, None]
        mask |= fill
    return out


def seen(lit_scene, all_scene, layout, w, h, n):
    """The room where n x n rays for each pixel of a w x h picture of the layout meet it, some rows of pixels at a time: those rows' number, the hits as Mitsuba has
    them, whether nothing of all_scene stands before each, and its place, its normal toward the camera and how far out along that its plane is."""
    ref = SITE['ref'][layout]
    for top in range(0, h, 128):
        rows_n = min(128, h - top)
        c, r = np.meshgrid((np.arange(w * n) + .5) / (w * n), (np.arange(top * n, (top + rows_n) * n) + .5) / (h * n))
        O = (middle(layout) - VIEW * CAMERA_BACK + ((c - .5) * ref['w'])[..., None] * RIGHT + ((.5 - r) * ref['h'])[..., None] * UP).reshape(-1, 3).astype(np.float32)
        ray = mi.Ray3f(mi.Point3f(*O.T), mi.Vector3f(*[float(v) for v in VIEW]))
        si_all, si_lit = all_scene.ray_intersect(ray), lit_scene.ray_intersect(ray)
        t_all = np.where(np.array(si_all.is_valid()), np.array(si_all.t), np.inf)
        t_lit = np.where(np.array(si_lit.is_valid()), np.array(si_lit.t), np.inf)
        hit = np.isfinite(t_lit) & (t_lit <= t_all + 1e-2)
        p = np.nan_to_num(np.array(si_lit.p).T.astype(np.float64), nan=0., posinf=0., neginf=0.)
        norm = np.nan_to_num(np.array(si_lit.n).T.astype(np.float64), nan=0., posinf=0., neginf=0.)
        norm[(norm @ VIEW) > 0] *= -1
        norm /= np.maximum(np.linalg.norm(norm, axis=1, keepdims=True), 1e-12)
        yield rows_n, si_lit, hit, p, norm, (norm * p).sum(1)


def grain_of(si):
    """Which way the grain runs: 0 along x, 1 along y (timber, desk: the first of the two numbers a picture is laid by)."""
    along = np.abs(np.nan_to_num(np.array(si.dp_du).T))
    return (along[:, 1] > along[:, 0]).astype(int)


def bare_layout(lit_scene, all_scene, layout):
    """For one layout: per-pixel linear albedo (averaged only over same-plane subpixels) and center-ray hit geometry (hit, p, n, d, grain)."""
    w, h = pixels(layout); n = MASK_SAMPLES; mid = n // 2
    albedos, hits, pts, norms, ds, grains = [], [], [], [], [], []
    for rows_n, si_lit, hit, p, norm, d in seen(lit_scene, all_scene, layout, w, h, n):
        grain = grain_of(si_lit)
        if hit.any():
            si_lit.wi = mi.Vector3f(0, 0, 1)  # of a plain diffuse, what goes straight out is its reflectance over pi
            refl = np.array(si_lit.bsdf().eval(mi.BSDFContext(), si_lit, mi.Vector3f(0, 0, 1), si_lit.is_valid())).T.astype(np.float32) * np.pi
            refl = np.where(hit[:, None], np.nan_to_num(refl, nan=0., posinf=0., neginf=0.), 0.)
        else:
            refl = np.zeros((len(hit), 3), np.float32)
        hit_ = hit.reshape(rows_n, n, w, n)
        p_ = p.reshape(rows_n, n, w, n, 3)
        norm_ = norm.reshape(rows_n, n, w, n, 3)
        d_ = d.reshape(rows_n, n, w, n)
        refl_ = refl.reshape(rows_n, n, w, n, 3)
        c_hit, c_p, c_norm, c_d = hit_[:, mid, :, mid], p_[:, mid, :, mid], norm_[:, mid, :, mid], d_[:, mid, :, mid]
        same = hit_ & c_hit[:, None, :, None] & ((norm_ * c_norm[:, None, :, None]).sum(-1) > .999) & (np.abs(d_ - c_d[:, None, :, None]) < .25)
        cnt = np.maximum(same.sum((1, 3)), 1)
        albedos.append(((refl_ * same[..., None]).sum((1, 3)) / cnt[..., None]).astype(np.float32))
        hits.append(c_hit); pts.append(c_p); norms.append(c_norm); ds.append(c_d); grains.append(grain.reshape(rows_n, n, w, n)[:, mid, :, mid])
    return tuple(map(np.concatenate, (albedos, hits, pts, norms, ds, grains)))


# bare.relief: a texel is so many of the picture's pixels a side (the size the page takes the albedo down to), told by so many rays a side. RELIEF_EVEN: the step of
# 255 that says no tilt, and "as the finish has it" of the rest; RELIEF_SPAN: how far from that the picture's ends are, so that all but a thousandth of the desk is
# inside them: the tilt itself, and of the finish's roughness and share so much more or less.
RELIEF_SHRINK, RELIEF_RAYS = 2, 6
ASTRAY = 1e-5                              # share of the rays; one in 28 million was, 2026-12-29
RELIEF_EVEN, RELIEF_SPAN = 128, (.05, .7, 1.)
# Three channels of numbers, none of them a colour: kept 4:4:4, and the coder minds the numbers and not how they look. At this the lamp's light on the desk is
# within 5 to 6 % of what it is without loss; at 4:2:0, 10 to 13 %.
RELIEF_QUALITY, RELIEF_CODER = 62, {**KEEP_FIBRES, 'tune': 'psnr'}


def relief_layout(told_scene, all_scene, layout):
    """For each texel of bare.relief: how the film on the wood is tilted across the grain (the rise of the relief over its run), alpha^2, the fibres' share, the number
    of its finish (0: nothing that shines). A texel spans several ridges. The tilts its mean leaves out make the film as much rougher, as does all tilt along the
    grain, a fifth of that across (LEAN mapping, Olano and Baker 2010, its two directions made one)."""
    w, h = (math.ceil(v / RELIEF_SHRINK) for v in pixels(layout)); n = RELIEF_RAYS; mid = n // 2
    out = []
    for rows_n, si, hit, _, norm, d in seen(told_scene, all_scene, layout, w, h, n):
        made = si.bsdf().eval_features(si, si.is_valid())
        rough, share, number = np.nan_to_num(np.array(made.diffuse_albedo).astype(np.float64))
        facing = np.nan_to_num(np.array(made.sh_frame.n).T.astype(np.float64))
        along = np.eye(3)[grain_of(si)]; along -= norm * (along * norm).sum(1, keepdims=True); along /= np.maximum(np.linalg.norm(along, axis=1, keepdims=True), 1e-12)
        up = np.where(hit & (rough > 0), (facing * norm).sum(1), 1.)
        astray = up <= .5  # a ray along the edge of a timber, taken for its one side by the face and for the other by the film
        assert astray.mean() < ASTRAY, 'bare: wood seen from behind'
        hit = hit & ~astray
        across, lengthwise = (-(facing * v).sum(1) / up for v in (np.cross(along, norm), along))
        cells = lambda a: a.reshape(rows_n, n, w, n, *a.shape[1:]).swapaxes(1, 2).reshape(rows_n, w, n * n, *a.shape[1:])
        norm_, d_, hit_ = cells(norm), cells(d), cells(hit & (rough > 0)); at = mid * n + mid
        same = hit_ & hit_[..., at, None] & ((norm_ * norm_[..., at, None, :]).sum(-1) > .999) & (np.abs(d_ - d_[..., at, None]) < .25)
        mean = lambda a: (cells(a) * same).sum(-1) / np.maximum(same.sum(-1), 1)
        tilt = mean(across)
        lost = mean(across ** 2) - tilt ** 2 + mean(lengthwise ** 2)
        out.append(np.stack([tilt, mean(rough ** 4) + lost, mean(share), np.rint(mean(number) * TOLD_MOST)], -1))
    return np.concatenate(out)


def relief_picture(relief, finishes):
    """bare.relief as it is kept, 8 bits: the tilt, and roughness (alpha's root, which the eye tells apart evenly) and share over those of the finish."""
    tilt, alpha2, share, number = np.moveaxis(relief, -1, 0)

    def over(value, key):  # 1 where the finish has none
        its = np.array([f.get(key, 0.) for f in finishes])[number.astype(int)]
        return np.where(its > 0, value / np.where(its > 0, its, 1), 1)

    codes = np.stack([tilt, np.sqrt(over(np.sqrt(alpha2), 'alpha')) - 1, over(share, 'share') - 1], -1) / RELIEF_SPAN
    return np.clip(np.rint((1 + codes) * RELIEF_EVEN), 0, 255).astype(np.uint8)


def cluster_planes(captured):
    """Finds every unique indoor plane (n, d) across layouts, merges float32 quantization duplicates, and returns (planes, ids_by_layout)."""
    raw_n, raw_d, raw_cnt = [], [], []
    layout_keys = {}
    for layout, (_, hit, _, norm, d, _) in captured.items():
        if not hit.any():
            layout_keys[layout] = None
            continue
        hn, hd = norm[hit], d[hit]
        q = np.column_stack([np.round(hn * 100).astype(np.int32), np.round(hd * 4).astype(np.int32)])
        uniq, inv, counts = np.unique(q, axis=0, return_inverse=True, return_counts=True)
        inv = inv.ravel()
        n_sum = np.column_stack([np.bincount(inv, weights=hn[:, k], minlength=len(uniq)) for k in range(3)])
        d_sum = np.bincount(inv, weights=hd, minlength=len(uniq))
        offset = len(raw_n)
        for i in range(len(uniq)):
            raw_n.append(n_sum[i] / np.linalg.norm(n_sum[i]))
            raw_d.append(d_sum[i] / counts[i])
            raw_cnt.append(int(counts[i]))
        layout_keys[layout] = inv + offset
    order = np.argsort(raw_cnt)[::-1]
    clusters = []
    bucket_to_cluster = np.zeros(len(raw_n), np.int32)
    for b in order:
        bn, bd, bc = raw_n[b], raw_d[b], raw_cnt[b]
        found = -1
        for ci, cl in enumerate(clusters):
            if bn @ cl[3] > .999 and abs(bd - cl[4]) < .25:
                found = ci
                break
        if found < 0:
            found = len(clusters)
            clusters.append([bn * bc, bd * bc, bc, bn, bd])
        else:
            cl = clusters[found]
            cl[0] = cl[0] + bn * bc; cl[1] += bd * bc; cl[2] += bc
            cl[3] = cl[0] / np.linalg.norm(cl[0]); cl[4] = cl[1] / cl[2]
        bucket_to_cluster[b] = found
    rank = sorted(range(len(clusters)), key=lambda i: (-clusters[i][2], round(clusters[i][4], 3), *[round(v, 3) for v in clusters[i][3]]))
    remap = np.zeros(len(clusters), np.int32)
    planes = []
    for new_id, old_i in enumerate(rank, 1):
        remap[old_i] = new_id
        planes.append((clusters[old_i][3], float(clusters[old_i][4])))
    assert len(planes) <= 255, f'bare: {len(planes)} planes exceed 8-bit index map'
    ids = {}
    for layout, (_, hit, *_) in captured.items():
        out = np.zeros(hit.shape, np.uint8)
        if layout_keys[layout] is not None:
            out[hit] = remap[bucket_to_cluster[layout_keys[layout]]].astype(np.uint8)
        ids[layout] = out
    return planes, ids


def bake_bare():
    """Writes light-free indoor data shared across all seasons and times: bare.albedo.<layout>.avif (sRGB linear reflectance),
    bare.plane.<layout>.png (lossless 8-bit plane index; 0 = garden, candlestick or paper), bare.relief.<layout>.avif (relief_layout, as relief_picture keeps it), and
    bare.json: the shared plane table, which way each plane's grain runs (`grain`, grain_of) and how it shines (`finish`, an index into `finishes`; alpha and share there are
    the means of what is seen of it), how to read bare.relief (`relief`), and `shoji`, the leaf by the opening as the desk's film mirrors it: its plane, its paper's right and
    lower edge, its colour."""
    t = time.time()
    lit_parts, skip_parts = {}, {}
    desk(lit_parts); window(lit_parts); closed_room(lit_parts, 'winter', 'day')
    sheet_of_paper(skip_parts, 'day'); candlestick(skip_parts)
    assert not (set(lit_parts) & set(skip_parts)), 'bare: lit and skipped part names collide'
    lit_bare = {k: {**{m: v for m, v in spec.items() if m != 'emitter'}, 'b': albedo_of(spec['b'])} for k, spec in lit_parts.items()}
    leaves = [k for k in lit_bare if k.startswith('shoji-') and k.endswith('-paper')]
    for k in leaves:
        lit_bare[k]['b'], shoji_color = two_sheets(lit_bare[k]['b'])
    skip_bare = {k: {**spec, 'b': diffuse((0, 0, 0))} for k, spec in skip_parts.items()}
    finish = {k: finish_of(spec['b']) for k, spec in lit_parts.items()}
    finishes = [{}] + [f for f in map(json.loads, sorted({json.dumps(f) for f in finish.values()}, reverse=True)) if f]
    assert len(finishes) < TOLD_MOST, 'bare: more finishes than told_of can number'
    told_scene = mi.load_dict({'type': 'scene', **{k: {**spec, 'b': told_of(lit_parts[k]['b'], finishes.index(finish[k]))} for k, spec in lit_bare.items()}})
    lit_scene = mi.load_dict({'type': 'scene', **lit_bare})
    all_scene = mi.load_dict({'type': 'scene', **lit_bare, **skip_bare})
    captured = {layout: bare_layout(lit_scene, all_scene, layout) for layout in LAYOUTS}
    planes, ids = cluster_planes(captured)
    told = {layout: bare_layout(told_scene, all_scene, layout)[0] for layout in LAYOUTS}
    seen_as = lambda of: [0] + [int(np.bincount(np.concatenate([of[layout][ids[layout] == i] for layout in LAYOUTS])).argmax()) for i in range(1, len(planes) + 1)]  # what most of a plane is
    plane_finish = seen_as({layout: np.rint(told[layout][..., 2] * TOLD_MOST).astype(int) for layout in LAYOUTS})
    plane_grain = seen_as({layout: captured[layout][5] for layout in LAYOUTS})
    relief = {layout: relief_layout(told_scene, all_scene, layout) for layout in LAYOUTS}
    every = np.concatenate([r.reshape(-1, 4) for r in relief.values()])
    for i, f in enumerate(finishes[1:], 1):
        of = every[every[:, 3] == i].mean(0)
        f.update(alpha=round(float(np.sqrt(of[1])), 4), **({'share': round(float(of[2]), 4)} if 'gain' in f else {}))
    beside = max((mi.load_dict({k: v for k, v in lit_parts[leaf].items() if k != 'b'}).bbox() for leaf in leaves), key=lambda box: (box.max.z, box.max.x))  # nothing stands before it
    plane_arr = np.array([[0., 0., 0., 0.]] + [[round(float(v), 6) for v in (*n, d)] for n, d in planes], np.float64)
    for layout in LAYOUTS:
        albedo, hit, p = captured[layout][:3]
        pid = ids[layout]
        if hit.any():
            w, h = pixels(layout); ref = SITE['ref'][layout]
            c, r = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
            O = middle(layout) + ((c - .5) * ref['w'])[..., None] * RIGHT + ((.5 - r) * ref['h'])[..., None] * UP
            pl = plane_arr[pid[hit]]
            pn, pd = pl[:, :3], pl[:, 3]
            rec = O[hit] + ((pd - (pn * O[hit]).sum(1)) / (pn @ VIEW))[:, None] * VIEW
            err = float(np.linalg.norm(rec - p[hit], axis=1).max())
            assert err < .5, f'bare {layout}: plane reconstruction error {err:.3f} plate units'
        else:
            err = 0.
        padded = pad_albedo(albedo, hit)
        albedo_im = Image.fromarray((np.clip(srgb(padded), 0, 1) * 255 + .5).astype(np.uint8))
        albedo_path, plane_path = OUT / f'bare.albedo.{layout}.avif', OUT / f'bare.plane.{layout}.png'
        replace(albedo_path, lambda to: albedo_im.save(to, 'AVIF', quality=AVIF_QUALITY, speed=4, advanced=KEEP_FIBRES))
        replace(plane_path, lambda to: Image.fromarray(pid, 'L').save(to, 'PNG', optimize=True, compress_level=9))
        relief_path = OUT / f'bare.relief.{layout}.avif'
        replace(relief_path, lambda to: Image.fromarray(relief_picture(relief[layout], finishes)).save(to, 'AVIF', quality=RELIEF_QUALITY, subsampling='4:4:4', speed=4, advanced=RELIEF_CODER))
        print('bare', layout, f'{len(planes)} planes', f'max_err={err:.4f}',
              f'albedo={albedo_path.stat().st_size}B', f'plane={plane_path.stat().st_size}B', f'relief={relief_path.stat().st_size}B', flush=True)
    bare_json = OUT / 'bare.json'
    meta = {'site': SITE['digest'], 'encoding': 'srgb', 'planes': plane_arr.tolist(), 'grain': plane_grain, 'finish': plane_finish, 'finishes': finishes,
            'relief': {'even': RELIEF_EVEN, 'span': RELIEF_SPAN},
            'shoji': {'z': round(float(beside.max.z), 3), 'right': round(float(beside.max.x), 3), 'foot': round(float(beside.min.y), 3), 'color': [round(float(v), 4) for v in shoji_color]}}
    replace(bare_json, lambda to: to.write((json.dumps(meta, indent=1) + '\n').encode()))
    print('bare done', round(time.time() - t, 1), 's', f'json={bare_json.stat().st_size}B', flush=True)


def stamp(season, spp):
    """What a traced npy was made of: the site's numbers, this script with the one it borrows from, and the samples."""
    return {'site': SITE['digest'], 'script': script_hash(), 'spp': spp}


def saved_npy(season, light, slot, layout, want):
    path = WORK / f'{season}.{light}.{slot}.{layout}.npy'
    note = path.with_suffix('.json')
    return path if path.exists() and note.exists() and json.loads(note.read_text('utf8')) == want else None


def parse_shots(spec):
    """Parses comma-separated '<light>' or '<light>.<slot>' tokens into ordered (light, slot) pairs; any night.<slot> adds moon.<slot>."""
    valid = set(ALL_SHOTS)
    asked = set()
    for token in spec.split(','):
        if token in LIGHTS:
            asked.update((token, slot) for slot in SLOTS['day' if token == 'day' else 'night'])
        elif '.' in token:
            pair = tuple(token.split('.', 1))
            if pair not in valid:
                sys.exit(f'unknown shot {token!r}; expected one of {LIGHTS} or <light>.<slot>')
            asked.add(pair)
        else:
            sys.exit(f'unknown shot {token!r}; expected one of {LIGHTS} or <light>.<slot>')
    asked.update(('moon', slot) for light, slot in list(asked) if light == 'night')
    return [pair for pair in ALL_SHOTS if pair in asked]  # night before moon


def trace_garden(season, light, slot, garden_parts, garden_lamps, layouts, spp):
    """The garden from the seat, for `layouts`."""
    scene = mi.load_dict({'type': 'scene', **garden_lamps, **garden_parts})
    many, per = (spp, 64) if light == 'day' else (spp * NIGHT_GARDEN, 256)
    return {layout: trace(scene, seated(layout), many, per=per, label=f'{season} {light}.{slot} {layout} garden') for layout in layouts}


def bake(season, shots, spp, resume):
    """Traces every requested (light, slot) pair, building the season's garden and maple once and keeping only one heavy scene in VRAM at a time."""
    want = stamp(season, spp)
    todo_by_shot = {pair: [l for l in LAYOUTS if not (resume and saved_npy(season, *pair, l, want))] for pair in shots}
    if not any(todo_by_shot.values()):
        return
    built = season_garden(season)
    garden_parts = built[0]
    seen_by_layout = {}
    night_garden = {}  # (slot, layout) -> moon's garden is that slot's night garden
    for light, slot in shots:
        todo = todo_by_shot[(light, slot)]
        if not todo:
            continue
        t0 = time.time()
        parts, lamps = lit(season, light, slot=slot, built=built)
        inside = {k: v for k, v in parts.items() if not k.startswith('garden-')}
        for layout in todo:
            if layout not in seen_by_layout:
                seen_by_layout[layout] = seen_through((inside, garden_parts), layout)
        room_scene = mi.load_dict({'type': 'scene', **lamps, **parts})
        indoors_traced = {layout: trace(room_scene, camera(layout), spp, label=f'{season} {light}.{slot} {layout} room', bare=True) for layout in todo}
        del room_scene
        for layout in todo:
            indoor = indoors_traced[layout]
            for part in (behind_flame, wax_glow) if light == 'night' else (wax_glow,):
                at, better, share = part(parts, lamps, layout)
                indoor[at] = indoor[at] * (1 - share) + better * share
            indoor *= 1 - seen_by_layout[layout][..., :1]  # what it saw of the garden is the garden's own pass
        need_garden = []
        gardens_traced = {}
        for layout in todo:
            if light == 'moon' and (slot, layout) in night_garden:
                gardens_traced[layout] = night_garden[(slot, layout)]
            elif light == 'moon' and (night_path := saved_npy(season, 'night', slot, layout, want)):
                gardens_traced[layout] = night_garden[(slot, layout)] = np.load(night_path).astype(np.float32)[..., 3:6]
            else:
                need_garden.append(layout)
        if need_garden:
            _, garden_lamps = outdoors(season, light, slot, built)
            fresh = trace_garden(season, light, slot, garden_parts, garden_lamps, need_garden, spp)
            gardens_traced.update(fresh)
            if light != 'day':
                for layout, img in fresh.items():
                    night_garden[(slot, layout)] = img
        for layout in todo:
            a = np.dstack([indoors_traced[layout], gardens_traced[layout], seen_by_layout[layout]]).astype(np.float16)
            replace(WORK / f'{season}.{light}.{slot}.{layout}.npy', lambda to: np.save(to, a))
            replace(WORK / f'{season}.{light}.{slot}.{layout}.json', lambda to: to.write(json.dumps(want).encode()))
        print('traced', season, f'{light}.{slot}', round(time.time() - t0, 1), 's', flush=True)


def main():
    global OUT, TMP
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('season', nargs='?', choices=SEASONS)
    parser.add_argument('lights', nargs='?', default=','.join(LIGHTS))
    parser.add_argument('--spp', type=int, default=512)
    parser.add_argument('--retone', action='store_true')
    parser.add_argument('--resume', action='store_true', help='keep what was already traced from the same numbers, script and samples')
    parser.add_argument('--bare', action='store_true', help='write light-free indoor albedo, plane index, relief and plane table')
    parser.add_argument('--out', type=Path, default=OUT, help='where the avif go')
    args = parser.parse_args()
    OUT = args.out.resolve()
    if args.bare:
        TMP = WORK / 'tmp' / 'bare'
        for d in (OUT, TMP):
            d.mkdir(parents=True, exist_ok=True)
        for layout in LAYOUTS:
            check_camera(layout)
        bake_bare()
        return
    if args.season is None:
        parser.error('season is required unless --bare is set')
    shots = parse_shots(args.lights)
    shot_set = set(shots)
    season = args.season
    TMP = WORK / 'tmp' / season
    for d in (OUT, TMP):
        d.mkdir(parents=True, exist_ok=True)
    needed = [(light, slot, layout) for light, slot in shots for layout in LAYOUTS] + [
        ('night', slot, 'wide') for light, slot in shots if light == 'moon' and ('night', slot) not in shot_set
    ]
    if any(light == 'day' for light, _ in shots) and ('day', STEADY['day']) not in shot_set:
        needed.append(('day', STEADY['day'], 'wide'))  # the day's white (eyes_light)
    for light, slot, layout in needed:
        if args.retone or (light, slot) not in shot_set:
            traced(season, light, slot, layout, check_script=not args.retone)
    for layout in LAYOUTS:
        check_camera(layout)
    if not args.retone:
        bake(season, shots, args.spp, args.resume)
    measures, manifest = WORK / 'measures.json', OUT / 'manifest.json'
    facts = json.loads(measures.read_text('utf8')) if measures.exists() else {}
    made = json.loads(manifest.read_text('utf8')) if manifest.exists() else {}
    for light, slot in shots:
        for layout in LAYOUTS:
            develop(season, light, slot, layout, facts, check_script=not args.retone)
            at = WORK / f'{season}.{light}.{slot}.{layout}.json'
            made.setdefault(season, {})[f'{season}.{light}.{slot}.{layout}.avif'] = json.loads(at.read_text('utf8'))['site']
    replace(measures, lambda to: to.write(json.dumps(facts, indent=1).encode()))
    replace(manifest, lambda to: to.write((json.dumps(made, indent=1, sort_keys=True) + '\n').encode()))
    contact_sheet(season)
    if all((OUT / f'{season}.{light}.{STEADY[light]}.wide.avif').exists() for light in ('day', 'night')):
        crops(season)


if __name__ == '__main__':
    main()
