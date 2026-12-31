"""Equirectangular room radiance maps for the lacquer box (docs/agent-runs/2026-12-26-room-for-the-box.md,
docs/plans/2026-12-25-gold-mirrors-the-room.md):
    python scripts/bake-box-room.py --draft
    python scripts/bake-box-room.py
    python scripts/bake-box-room.py --calibration
    python scripts/bake-box-room.py --check
    python scripts/bake-box-room.py --draft --keys winter.day.noon,winter.moon.west --out .shots/box-draft

Imports the closed shoin room and lights from scripts/bake-room.py (without the box and without direct flame
emission), path traces 512x256 linear physical radiance panoramas from the middle of the lid (0, 0, 0) for every
sky slot of room-sky.js (4 seasons x 5 hours of the day and 4 places of the moon) and 1 candle-lit room, projects
3rd-order SphericalHarmonics3 coefficients (excluding the daytime left-wall high shoji's direct emission so diffuse
light is not double-counted), and writes src/studies/toji/plate/room/box/*.avif + box.json, with a picture of where
the sun or the moon comes to the paper (*.sun.png) for each slot that lets it near the box. The page's exposure comes
from the same file (calibrate()), so bake-room.py's pictures of this site must be there: trace them first.
"""
import argparse, functools, importlib.util, io, json, math, os, subprocess, sys, time
from pathlib import Path

sys.dont_write_bytecode = True
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location('bake_room', ROOT / 'scripts/bake-room.py')
BR = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(BR)

import drjit as dr
import mitsuba as mi

WORK = ROOT / '.shots/shoin/box'
OUT_SITE = ROOT / 'src/studies/toji/plate/room/box'
OUT = OUT_SITE  # --out moves it
BR.TMP = WORK / 'tmp'

SEASONS = ('spring', 'summer', 'autumn', 'winter')
SKIES = ('day', 'moon')  # what lights a panorama besides the candle; box.json's calibration calls the second one night
MAPS = tuple([f'{s}.{light}.{slot}' for s in SEASONS for light in SKIES for slot in BR.SLOTS['day' if light == 'day' else 'night']] + ['candle'])


def cell_of(kind):
    """(season, light, slot) of a key of MAPS. The candle's is any night with everything else put out."""
    return ('winter', 'night', BR.STEADY['night']) if kind == 'candle' else tuple(kind.split('.'))


def light_of(kind):
    return 'candle' if kind == 'candle' else cell_of(kind)[1]


def part_of_day(light):
    return 'day' if light == 'day' else 'night'

PANO_W, PANO_H = 512, 256
ORIGIN = np.array([0.0, 0.0, 0.0], np.float64)

# Encoding: 8-bit 4:4:4 full-range AVIF storing per-image continuous 2-piece log1p:
#   t = split * log1p(x / scale) / log1p(knee / scale)                    for x <= knee
#   t = split + (1 - split) * log(x / knee) / log(vmax / knee)            for x > knee
# When vmax <= KNEE_TRIGGER * p99.95 (day, candle), knee == vmax and split == 1.0 (pure single log1p).
# When rare bright pixels (e.g. moon's distant lantern fire) sit far above the room, knee keeps KNEE_SPLIT (94%) of
# the 8-bit code range on the room/shoji/sky while still encoding up to vmax without clipping.
AVIF_QUALITY = 97
AVIF_SPEED = 2
LOG_DARK_PERCENTILE = 2.0
LOG_SCALE_RATIO = 0.65
KNEE_PERCENTILE = 99.95
KNEE_HEADROOM = 1.05
KNEE_TRIGGER = 4.0
KNEE_SPLIT = 0.94
# 4x4 Bayer ordered dither (+/-0.5 LSB) prevents correlated rounding bias across uniform shoji/sky patches.
BAYER4 = (np.array([
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
], dtype=np.float64) + 0.5) / 16.0 - 0.5

# Sampling defaults (draft finishes < 1 min; full gives clean low-noise radiance).
DRAFT_SPP = {'day': 64, 'moon': 64, 'candle': 128}
FULL_SPP = {'day': 512, 'moon': 512, 'candle': 2048}
PASS_PER = 64
FIREFLY_CLAMP = 20.0  # only suppress extreme rare fireflies so irradiance stays unbiased
DENOISE_PAD = 32      # horizontal wrap padding (pixels) for seamless OptiX denoising

# Check settings
IRRAD_SAMPLES = 524288
PARALLAX_RAYS_PER_PT = 1024
PARALLAX_SPP = 512
MIRROR_W, MIRROR_H = 480, 320
MIRROR_SPP = 256
SIZE_LIMIT_BYTES = 300 * 1024 * len(MAPS) // 9  # 300 KB was allowed for 9 panoramas: the same for each, the sun's pictures with them

# Where the sun comes to the paper about the box (*.sun.png). Plate units.
SUN_TEXEL = 4.0          # a texel's side to begin with
SUN_COARSER = 1.25       # by which it grows while the picture is over SUN_BYTES
SUN_BYTES = 8 * 1024
SUN_OVER_PAPER = 0.5     # the rays start this high, so the paper's fibres do not count
SUN_LEAST = 0.05         # less of the disc than this anywhere the box or its shadow can be: no picture
SUN_MARGIN = 180.0       # round what the box reaches: the paper its walls mirror (to about 140 out), the soft edge, the blurred reading of it (room-env.js), the box leaning with the hand
PIECES_HIGH = 40.0       # what the raised pieces stand over the dome and the hills' swell of lid.js, generously
OPENINGS = 9             # places of the lid between shut and open whose reach is taken

# Room bounding box for parallax correction (getParallaxCorrectNormal):
# Left/right/back walls and ceiling match closed_room(); desk is the floor plane;
# window plane sits at the midpoint of the shoji sill track depth (WINDOW_Z - deep / 2).
def room_bounds():
    left = float(BR.mm(BR.WALL_LEFT))
    right = float(BR.mm(BR.WALL_RIGHT))
    desk_y = float(BR.DESK_Y)
    ceiling_y = float(BR.DESK_Y + BR.mm(BR.CEILING))
    window_z = float(BR.WINDOW_Z - BR.SHOIN['window']['deep'] * 0.5)
    back_z = float(BR.mm(BR.WALL_BACK))
    return np.array([left, desk_y, window_z], np.float64), np.array([right, ceiling_y, back_z], np.float64)


@functools.lru_cache(maxsize=None)
def lid_table():
    """LID of src/studies/toji/plate/lid.js (SSOT)."""
    code = "import {LID} from './src/studies/toji/plate/lid.js'; console.log(JSON.stringify(LID));"
    out = subprocess.run(['node', '--input-type=module', '-e', code], cwd=str(ROOT), capture_output=True, text=True, encoding='utf8', check=True).stdout
    return json.loads(out)


def lid_rim():
    r = lid_table()['rim']
    return float(r['halfW']), float(r['halfH'])


def replace(path, write):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f'.{path.name}.{os.getpid()}.tmp')
    try:
        with open(tmp, 'wb') as f:
            write(f)
        os.replace(tmp, path)
    finally:
        if tmp.exists():
            tmp.unlink()


# ---- equirectangular projection (matches three.js r186 equirectUv(dir) with flipY=true)
def equirect_dirs(h, w, ju=0.5, jv=0.5):
    """Unit direction (h, w, 3) for each texel center (or jittered offset ju, jv in [0, 1]).
    Row 0 is v = 1 (+Y zenith); u = atan2(z, x) / (2*pi) + 0.5, v = asin(y) / pi + 0.5."""
    c = (np.arange(w, dtype=np.float64)[None, :] + ju) / w
    r = (np.arange(h, dtype=np.float64)[:, None] + jv) / h
    phi = (c - 0.5) * (2.0 * np.pi)
    el = (0.5 - r) * np.pi
    ce = np.cos(el)
    se = np.broadcast_to(np.sin(el), (h, w))
    return np.stack([ce * np.cos(phi), se, ce * np.sin(phi)], axis=-1)


def equirect_solid_angles(h, w):
    """Exact spherical solid angle (h, w) of every equirectangular texel (sums to 4*pi)."""
    r0 = np.arange(h, dtype=np.float64) / h
    r1 = (np.arange(h, dtype=np.float64) + 1.0) / h
    el_hi = (0.5 - r0) * np.pi
    el_lo = (0.5 - r1) * np.pi
    domega_row = (np.sin(el_hi) - np.sin(el_lo)) * (2.0 * np.pi / w)
    return np.broadcast_to(domega_row[:, None], (h, w)).copy()


def sample_equirect(img, dirs):
    """Bilinear lookup matching three.js r186 equirectUv(dir) with u repeat, v clamp, flipY=true."""
    h, w = img.shape[:2]
    d = np.asarray(dirs, np.float64)
    d = d / np.maximum(np.linalg.norm(d, axis=-1, keepdims=True), 1e-12)
    u = np.arctan2(d[..., 2], d[..., 0]) / (2.0 * np.pi) + 0.5
    v = np.arcsin(np.clip(d[..., 1], -1.0, 1.0)) / np.pi + 0.5
    # flipY=true: image row 0 is v=1, row h-1 is v=0
    x = u * w - 0.5
    y = (1.0 - v) * h - 0.5
    x0 = np.floor(x).astype(np.int64)
    y0 = np.floor(y).astype(np.int64)
    fx = (x - x0)[..., None]
    fy = (y - y0)[..., None]
    ix0 = x0 % w
    ix1 = (x0 + 1) % w
    iy0 = np.clip(y0, 0, h - 1)
    iy1 = np.clip(y0 + 1, 0, h - 1)
    c00 = img[iy0, ix0]
    c10 = img[iy0, ix1]
    c01 = img[iy1, ix0]
    c11 = img[iy1, ix1]
    return (c00 * (1.0 - fx) + c10 * fx) * (1.0 - fy) + (c01 * (1.0 - fx) + c11 * fx) * fy


def box_project(points, dirs, bmin, bmax, origin=ORIGIN):
    """three.js r186 getParallaxCorrectNormal: intersect ray (p, d) with box [bmin, bmax], return normalize(hit - origin)."""
    p = np.asarray(points, np.float64)
    d = np.asarray(dirs, np.float64)
    d = d / np.maximum(np.linalg.norm(d, axis=-1, keepdims=True), 1e-12)
    inv_d = np.where(np.abs(d) > 1e-9, 1.0 / np.where(np.abs(d) > 1e-9, d, 1.0), np.copysign(1e12, d))
    t1 = (bmax - p) * inv_d
    t2 = (bmin - p) * inv_d
    tmax = np.maximum(t1, t2)
    t = np.min(tmax, axis=-1, keepdims=True)
    hit = p + t * d
    v = hit - origin
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


# ---- spherical harmonics (three.js r186 SphericalHarmonics3 basis)
def sh_basis(dirs):
    """Evaluate 9 orthonormal real SH basis functions matching three.js SphericalHarmonics3.getBasisAt."""
    x, y, z = dirs[..., 0], dirs[..., 1], dirs[..., 2]
    return np.stack([
        np.full_like(x, 0.28209479177387814),
        0.4886025119029199 * y,
        0.4886025119029199 * z,
        0.4886025119029199 * x,
        1.0925484305920792 * x * y,
        1.0925484305920792 * y * z,
        0.31539156525252005 * (3.0 * z * z - 1.0),
        1.0925484305920792 * x * z,
        0.5462742152960396 * (x * x - y * y),
    ], axis=-1)


def project_sh(img, dirs, domega):
    """Integrate radiance img (h, w, 3) against SH basis -> (9, 3) coefficients."""
    Y = sh_basis(dirs)  # (h, w, 9)
    w = domega[..., None]  # (h, w, 1)
    # coeffs[k, c] = sum_{h,w} img[h,w,c] * Y[h,w,k] * domega[h,w]
    return np.einsum('hwc,hwk,hw->kc', img, Y, domega)


def sh_irradiance_at(coeffs, normal):
    """Matches three.js r186 SphericalHarmonics3.getIrradianceAt(normal)."""
    x, y, z = [float(v) for v in (np.asarray(normal, np.float64) / np.linalg.norm(normal))]
    c = np.asarray(coeffs, np.float64)
    return (
        c[0] * 0.886227
        + c[1] * (2.0 * 0.511664 * y)
        + c[2] * (2.0 * 0.511664 * z)
        + c[3] * (2.0 * 0.511664 * x)
        + c[4] * (2.0 * 0.429043 * x * y)
        + c[5] * (2.0 * 0.429043 * y * z)
        + c[6] * (0.743125 * z * z - 0.247708)
        + c[7] * (2.0 * 0.429043 * x * z)
        + c[8] * (0.429043 * (x * x - y * y))
    )


# ---- per-channel 2-piece log1p AVIF encoding / decoding
# Normalising each RGB channel to its own [scale_c, knee_c, max_c] range both maximises
# 8-bit precision per channel and whitens strongly tinted scenes (orange candle, blue moon)
# in encoded space so AVIF's YCbCr stage sees near-zero chroma (minimal chroma loss & smaller files).
def encode_log1p(img, indoor_mask=None):
    """Encode linear HDR float32 image (h, w, 3) to 8-bit uint8 using per-channel continuous 2-piece log1p."""
    arr = np.maximum(np.asarray(img, np.float64), 0.0)
    u8 = np.zeros(arr.shape, np.uint8)
    scales, knees, vmaxs, splits = [], [], [], []
    h, w = arr.shape[:2]
    dither = np.tile(BAYER4, (math.ceil(h / 4), math.ceil(w / 4)))[:h, :w]
    for ch in range(3):
        a = arr[..., ch]
        vmax = max(float(a.max()), 1e-6)
        sel = a > 1e-9
        if indoor_mask is not None:
            sel = sel & indoor_mask
        dark = float(np.percentile(a[sel], LOG_DARK_PERCENTILE)) if sel.any() else vmax * 1e-3
        scale = max(dark * LOG_SCALE_RATIO, vmax * 1e-6, 1e-7)
        p_hi = float(np.percentile(a, KNEE_PERCENTILE))
        if vmax > KNEE_TRIGGER * max(p_hi, scale * 10.0):
            knee = min(max(p_hi * KNEE_HEADROOM, scale * 10.0), vmax * 0.5)
            split = KNEE_SPLIT
            denom_lo = math.log1p(knee / scale)
            denom_hi = math.log(vmax / knee)
            t_lo = split * np.log1p(np.minimum(a, knee) / scale) / denom_lo
            t_hi = split + (1.0 - split) * np.log(np.maximum(a, knee) / knee) / denom_hi
            t = np.where(a <= knee, t_lo, t_hi)
        else:
            knee = vmax
            split = 1.0
            t = np.log1p(a / scale) / math.log1p(vmax / scale)
        # Keep exact zero pixels at 0 (e.g. candle's open window); dither positive values to avoid patch rounding bias.
        q = np.where(a > 0.0, t * 255.0 + dither, 0.0)
        u8[..., ch] = np.clip(np.round(q), 0, 255).astype(np.uint8)
        scales.append(float(scale))
        knees.append(float(knee))
        vmaxs.append(float(vmax))
        splits.append(float(split))
    return u8, scales, knees, vmaxs, splits


def decode_log1p(u8, scales, knees, vmaxs, splits):
    """Invert per-channel encode_log1p."""
    u8_f = np.asarray(u8, np.float64) / 255.0
    out = np.zeros(u8_f.shape, np.float32)
    for ch in range(3):
        t = u8_f[..., ch]
        scale, knee, vmax, split = scales[ch], knees[ch], vmaxs[ch], splits[ch]
        if split >= 1.0 or knee >= vmax:
            out[..., ch] = (scale * np.expm1(t * math.log1p(vmax / scale))).astype(np.float32)
        else:
            denom_lo = math.log1p(knee / scale)
            denom_hi = math.log(vmax / knee)
            x_lo = scale * np.expm1((np.minimum(t, split) / split) * denom_lo)
            x_hi = knee * np.exp(((np.maximum(t, split) - split) / (1.0 - split)) * denom_hi)
            out[..., ch] = np.where(t <= split, x_lo, x_hi).astype(np.float32)
    return out


def save_avif(path, u8):
    im = Image.fromarray(u8, 'RGB')
    replace(path, lambda to: im.save(to, 'AVIF', quality=AVIF_QUALITY, subsampling='4:4:4', range='full', speed=AVIF_SPEED))


def load_decoded(path, entry):
    u8 = np.asarray(Image.open(path).convert('RGB'), np.uint8)
    return decode_log1p(u8, entry['scale'], entry['knee'], entry['max'], entry['split'])


# ---- scene building (imports everything from bake-room.py, no duplication)
def use_tmp(season):
    """The season's own folder for the meshes bake-room.py writes: a garden kept from before still points into it."""
    BR.TMP = WORK / 'tmp' / season
    BR.TMP.mkdir(parents=True, exist_ok=True)


@functools.lru_cache(maxsize=None)
def season_built(season):
    use_tmp(season)
    return BR.season_garden(season)


def lit_for(kind):
    """bake-room.py's lit() for a key of MAPS, the season's garden built once: (parts, lamps)."""
    season, light, slot = cell_of(kind)
    built = season_built(season)
    use_tmp(season)
    return BR.lit(season, light, alone=kind == 'candle', slot=slot, built=built)


def key_glow_of(parts):
    """The radiance of the high shoji's paper, zero when it has none of its own."""
    emitter = parts['key-paper'].get('emitter')
    return np.array(emitter['radiance']['value'], np.float64) if emitter else np.zeros(3)


def dark(parts):
    return {k: {m: v for m, v in spec.items() if m != 'emitter'} for k, spec in parts.items()}


def build_room_scene(kind):
    """The room as bake-room.py traces it (lit()), for a key of MAPS ('candle': by the candle alone).
    Returns (mi_scene, parts, the parts without lights when the flame is to be looked past, key_glow_rgb)."""
    parts, lamps = lit_for(kind)
    # The maple stays. When the garden was a model its crown stood 37 cm before the lid, and the panorama, looked up by where a ray leaves the room, printed
    # its leaves all over the lid. It is 7 m off now: seen from anywhere on the lid it lies the same way, as far things should.
    scene = mi.load_dict({'type': 'scene', **lamps, **parts})
    # the key paper's glow, so the denoiser keeps the high shoji's lattice crisp
    key_glow = key_glow_of(parts)
    return scene, parts, mi.load_dict({'type': 'scene', **dark(parts)}) if kind == 'candle' else None, key_glow


def advance_past_flame(geom_scene, origins, dirs):
    """For candle-only tracing: intersect room geometry (without flame.ply) and advance each ray origin
    to just in front of its first room hit, so primary rays never hit flame.ply while all bounced light
    from flame.ply on the walls, shoji, desk and candlestick is traced normally. Returns (new_origins, hit_mask)."""
    o = np.asarray(origins, np.float32)
    d = np.asarray(dirs, np.float32)
    ray = mi.Ray3f(mi.Point3f(o[:, 0], o[:, 1], o[:, 2]), mi.Vector3f(d[:, 0], d[:, 1], d[:, 2]))
    si = geom_scene.ray_intersect(ray)
    valid = np.array(si.is_valid(), dtype=bool)
    t = np.where(valid, np.array(si.t, dtype=np.float64), 0.0)
    # Place ray origin 0.1 plate units (0.05 mm) in front of the surface hit, safely past flame.ply.
    step = np.maximum(0.0, t - np.minimum(0.1, 0.25 * t))
    new_o = (o.astype(np.float64) + step[:, None] * d.astype(np.float64)).astype(np.float32)
    return new_o, valid


def trace_rays(scene, origins, dirs, spp, geom_scene=None, seed=1, per=PASS_PER, clamp=FIREFLY_CLAMP):
    """Path-trace a batch of rays (N, 3) from origins (N, 3) along dirs (N, 3). Returns (N, 3) float32 linear radiance."""
    origins = np.asarray(origins, np.float32)
    dirs = np.asarray(dirs, np.float32)
    dirs = dirs / np.maximum(np.linalg.norm(dirs, axis=-1, keepdims=True), 1e-12)
    n = len(dirs)
    active = np.ones(n, dtype=bool)
    if geom_scene is not None:
        origins, active = advance_past_flame(geom_scene, origins, dirs)
    per = min(per, max(1, math.ceil(spp / 3)))
    sizes = [min(per, spp - k) for k in range(0, spp, per)]
    integrator = mi.load_dict({'type': 'path', 'max_depth': BR.DEPTH})
    o_buf = mi.Point3f(origins[:, 0], origins[:, 1], origins[:, 2])
    d_buf = mi.Vector3f(dirs[:, 0], dirs[:, 1], dirs[:, 2])
    passes = []
    for k, m in enumerate(sizes):
        sampler = mi.load_dict({'type': 'independent'})
        sampler.seed(seed + k * 997, n * m)
        idx = dr.arange(mi.UInt32, n * m) // m
        ray = mi.Ray3f(dr.gather(mi.Point3f, o_buf, idx), dr.gather(mi.Vector3f, d_buf, idx))
        L = integrator.sample(scene, sampler, ray)[0]
        out = dr.zeros(mi.Color3f, n)
        dr.scatter_add(out, L, idx)
        arr = np.array(out).reshape(3, -1).T / m
        arr[~active] = 0.0
        passes.append(np.nan_to_num(arr, nan=0.0, posinf=0.0, neginf=0.0))
    passes = np.stack(passes, axis=0)
    if clamp and len(passes) >= 3:
        med = np.median(passes, axis=0)
        clamped = np.minimum(passes, np.maximum(clamp * med, 1e-6))
        total = np.average(clamped, axis=0, weights=sizes)
    else:
        total = np.average(passes, axis=0, weights=sizes)
    return np.maximum(total, 0.0).astype(np.float32)


def denoise_equirect(img, vis_indoor, vis_key, key_glow):
    """Horizontally wrapped OptiX denoising on indirect indoor radiance; keeps analytical outside pixels
    and direct key-paper emission untouched so high-shoji edges stay sharp and irradiance stays conserved."""
    direct_key = vis_key[..., None] * key_glow[None, None, :]
    residual = np.maximum(img - direct_key, 0.0).astype(np.float32)
    p = DENOISE_PAD
    padded = np.concatenate([residual[:, -p:], residual, residual[:, :p]], axis=1)
    h, w = padded.shape[:2]
    denoised = np.array(mi.OptixDenoiser(input_size=[w, h])(mi.TensorXf(padded)))[:, p:-p, :3]
    denoised = np.maximum(np.nan_to_num(denoised, nan=0.0, posinf=0.0, neginf=0.0), 0.0)
    recombined = denoised + direct_key
    blend = np.clip(vis_indoor, 0.0, 1.0)[..., None]
    return (blend * recombined + (1.0 - blend) * img).astype(np.float32)


def trace_panorama(scene, geom_scene, spp, vis_indoor, vis_key, key_glow, label=''):
    """Trace a 512x256 equirectangular panorama from ORIGIN with subpixel jitter across passes."""
    n = PANO_W * PANO_H
    per = min(PASS_PER, max(1, math.ceil(spp / 4)))
    sizes = [min(per, spp - k) for k in range(0, spp, per)]
    integrator = mi.load_dict({'type': 'path', 'max_depth': BR.DEPTH})
    rng = np.random.default_rng(abs(hash(label)) % (2 ** 31))
    o_base = np.broadcast_to(ORIGIN.astype(np.float32), (n, 3)).copy()
    passes = []
    t0 = time.time()
    for k, m in enumerate(sizes):
        ju = rng.uniform(0.0, 1.0, (PANO_H, PANO_W))
        jv = rng.uniform(0.0, 1.0, (PANO_H, PANO_W))
        dirs = equirect_dirs(PANO_H, PANO_W, ju, jv).reshape(-1, 3).astype(np.float32)
        if geom_scene is not None:
            o_use, active = advance_past_flame(geom_scene, o_base, dirs)
            o_buf = mi.Point3f(o_use[:, 0], o_use[:, 1], o_use[:, 2])
        else:
            active = None
            o_buf = None
        d_buf = mi.Vector3f(dirs[:, 0], dirs[:, 1], dirs[:, 2])
        sampler = mi.load_dict({'type': 'independent'})
        sampler.seed(101 + k * 997, n * m)
        idx = dr.arange(mi.UInt32, n * m) // m
        ray_o = dr.gather(mi.Point3f, o_buf, idx) if o_buf is not None else mi.Point3f(float(ORIGIN[0]), float(ORIGIN[1]), float(ORIGIN[2]))
        ray = mi.Ray3f(ray_o, dr.gather(mi.Vector3f, d_buf, idx))
        L = integrator.sample(scene, sampler, ray)[0]
        out = dr.zeros(mi.Color3f, n)
        dr.scatter_add(out, L, idx)
        arr = np.array(out).reshape(3, -1).T / m
        if active is not None:
            arr[~active] = 0.0
        passes.append(np.nan_to_num(arr, nan=0.0, posinf=0.0, neginf=0.0).reshape(PANO_H, PANO_W, 3))
    passes = np.stack(passes, axis=0)
    raw = np.average(passes, axis=0, weights=sizes)
    if len(passes) >= 3:
        med = np.median(passes, axis=0)
        clamped = np.minimum(passes, np.maximum(FIREFLY_CLAMP * med, 1e-6))
        total = np.average(clamped, axis=0, weights=sizes)
    else:
        total = raw
    cut = 1.0 - float((total @ BR.LUMA).sum()) / max(float((raw @ BR.LUMA).sum()), 1e-12)
    clean = denoise_equirect(np.maximum(total, 0.0), vis_indoor, vis_key, key_glow)
    denoise_shift = (float((clean @ BR.LUMA).sum()) / max(float((total @ BR.LUMA).sum()), 1e-12) - 1.0) * 100.0
    print(f'pano {label:12s} spp={spp:4d} {time.time() - t0:5.1f}s firefly={cut * 100:.3f}% denoise={denoise_shift:+.2f}% max={clean.max():.4f}', flush=True)
    return clean


def pano_masks(parts, sub=4):
    """Per-pixel visibility masks from ORIGIN (PANO_H, PANO_W):
    - vis_key: fraction of pixel directly hitting key-paper (high shoji)
    - vis_indoor: fraction of pixel hitting any indoor part (not escaping out the window or hitting eaves)"""
    geom_all = {k: {m: v for m, v in spec.items() if m != 'emitter'} for k, spec in parts.items()}
    geom_indoor = {k: v for k, v in geom_all.items() if k != 'eaves' and not k.startswith('garden-')}
    geom_key = {'key-paper': geom_all['key-paper']}
    sc_all = mi.load_dict({'type': 'scene', **geom_all})
    sc_indoor = mi.load_dict({'type': 'scene', **geom_indoor})
    sc_key = mi.load_dict({'type': 'scene', **geom_key})

    vis_key = np.zeros((PANO_H, PANO_W), np.float64)
    vis_indoor = np.zeros((PANO_H, PANO_W), np.float64)
    for sy in range(sub):
        for sx in range(sub):
            dirs = equirect_dirs(PANO_H, PANO_W, (sx + 0.5) / sub, (sy + 0.5) / sub).reshape(-1, 3).astype(np.float32)
            ray = mi.Ray3f(mi.Point3f(float(ORIGIN[0]), float(ORIGIN[1]), float(ORIGIN[2])), mi.Vector3f(dirs[:, 0], dirs[:, 1], dirs[:, 2]))
            si_all = sc_all.ray_intersect(ray)
            si_in = sc_indoor.ray_intersect(ray)
            si_k = sc_key.ray_intersect(ray)
            t_all = np.where(np.array(si_all.is_valid()), np.array(si_all.t), np.inf)
            t_in = np.where(np.array(si_in.is_valid()), np.array(si_in.t), np.inf)
            t_k = np.where(np.array(si_k.is_valid()), np.array(si_k.t), np.inf)
            vis_key += (np.isfinite(t_k) & (t_k <= t_all + 1e-2)).reshape(PANO_H, PANO_W)
            vis_indoor += (np.isfinite(t_in) & (t_in <= t_all + 1e-2)).reshape(PANO_H, PANO_W)
    return vis_key / (sub * sub), vis_indoor / (sub * sub)


# ---- calibration: how the page shows the box, and where the sun or the moon comes to it
def paper_albedo(time_of):
    """What the sheet of bake-room.py's sheet_of_paper() throws back, on the mean."""
    return BR.unsrgb(BR.paper_srgb(time_of, BR.paper_tile())).reshape(-1, 3).mean(0) * BR.PAPER_ALBEDO


@functools.lru_cache(maxsize=1)
def sun_scene(season):
    """What stands between the paper and the sky: the room and the garden with no box, no desk and no sheet, and no light."""
    parts, _ = lit_for(f'{season}.day.{BR.STEADY["day"]}')
    return mi.load_dict({'type': 'scene', **dark({k: v for k, v in parts.items() if k not in ('desk', 'paper')})})


def box_states():
    """Where the box can be, as (how far the lid has slid back, how high it then stands over the paper). The body stays; the lid rises and slides."""
    lid, table = BR.SITE['box']['lid'], lid_table()
    shut = lid['top'] - BR.PAPER_Y + table['dome'] + table['swell'] + PIECES_HIGH
    return [(float(a) * table['open']['slide'], shut + float(a) * table['open']['lift']) for a in np.linspace(0, 1, OPENINGS)]


def shadow_way(toward):
    """How far along x and z, the way to the sun, a point of the paper goes for each unit it climbs toward it."""
    return np.array([toward[0] / toward[1], toward[2] / toward[1]])


def reach_rect(toward):
    """(x0, z0, x1, z1) round every point of the paper that the box, or what stands on it, lies on or lies before the sun from."""
    lid, (kx, kz) = BR.SITE['box']['lid'], shadow_way(toward)
    xs, zs = [], []
    for slid, high in box_states():
        for up in (0.0, high):
            xs += [-lid['halfW'] - up * kx, lid['halfW'] - up * kx]
            zs += [-lid['halfH'] - slid - up * kz, lid['halfH'] - slid - up * kz]
    return min(xs) - SUN_MARGIN, min(zs) - SUN_MARGIN, max(xs) + SUN_MARGIN, max(zs) + SUN_MARGIN


def reached(x, z, toward):
    """Which points of the paper (x, z) have the box on them or between them and the sun, the lid shut or anywhere open."""
    lid, k = BR.SITE['box']['lid'], shadow_way(toward)
    hit = np.zeros(x.shape, bool)
    for slid, high in box_states():
        low, top = np.zeros(x.shape), np.full(x.shape, high)
        for at, way, a, b in ((x, k[0], -lid['halfW'], lid['halfW']), (z, k[1], -lid['halfH'] - slid, lid['halfH'] - slid)):
            way = way if abs(way) > 1e-9 else 1e-9
            enter, leave = (a - at) / way, (b - at) / way
            low, top = np.maximum(low, np.minimum(enter, leave)), np.minimum(top, np.maximum(enter, leave))
        hit |= low <= top
    return hit


def texels(rect, texel):
    """The centres of a picture's texels, row 0 at z0 and column 0 at x0, and its rect, whole texels wide."""
    x0, z0, x1, z1 = rect
    cols, rows = math.ceil((x1 - x0) / texel), math.ceil((z1 - z0) / texel)
    x, z = np.meshgrid(x0 + (np.arange(cols) + .5) * texel, z0 + (np.arange(rows) + .5) * texel)
    return x, z, [x0, z0, x0 + cols * texel, z0 + rows * texel]


def sun_seen(scene, ways, x, z, texel):
    """The share of the disc seen from each texel of the paper: a ray a direction of BR.parallel(), each from its own place in the texel."""
    n = len(ways)
    across = 2 ** (int(math.log2(n)) // 2)
    seen = np.zeros(x.shape)
    for k, way in enumerate(ways):
        u, v = (k % across + .5) / across - .5, (k // across + .5) / (n // across) - .5
        o = np.stack([x + u * texel, np.full(x.shape, BR.PAPER_Y + SUN_OVER_PAPER), z + v * texel], -1).reshape(-1, 3).astype(np.float32)
        ray = mi.Ray3f(mi.Point3f(*o.T), mi.Vector3f(*[float(c) for c in way]))
        seen += ~np.array(scene.ray_test(ray)).reshape(x.shape)
    return seen / n


def sun_picture(season, light, slot):
    """(8-bit share of the disc, its rect, the PNG's bytes), or None when no sun or moon comes near the box."""
    info = BR.sky_of(season, light, slot)
    if info is None:
        return None
    _, sun, high, _ = BR.weather(season, light, slot)
    lamps = BR.parallel(season, light, slot, high, sun)  # the very directions the picture was lit from
    ways = [-np.array(lamp['direction'], np.float64) for lamp in lamps.values()]
    ways = [w / np.linalg.norm(w) for w in ways]
    toward = info['toward']
    texel, scene = SUN_TEXEL, sun_scene(season)
    while True:
        x, z, rect = texels(reach_rect(toward), texel)
        seen = sun_seen(scene, ways, x, z, texel)
        near = reached(x, z, toward)
        if seen[near].max(initial=0.0) < SUN_LEAST:
            return None
        u8 = np.round(seen * 255).astype(np.uint8)
        data = io.BytesIO()
        Image.fromarray(u8, 'L').save(data, 'PNG', optimize=True, compress_level=9)
        if len(data.getvalue()) <= SUN_BYTES:
            return u8, rect, data.getvalue()
        texel *= SUN_COARSER


def on_paper(x, z, u8, rect):
    """The picture read at points of the paper, bilinear, 0 outside it: the share of the disc."""
    x0, z0, x1, z1 = rect
    rows, cols = u8.shape
    a, b = (x - x0) / (x1 - x0) * cols - .5, (z - z0) / (z1 - z0) * rows - .5
    inside = (a > -.5) & (a < cols - .5) & (b > -.5) & (b < rows - .5)
    a, b = np.clip(a, 0, cols - 1), np.clip(b, 0, rows - 1)
    i, j = np.minimum(a.astype(int), cols - 2), np.minimum(b.astype(int), rows - 2)
    f, g = a - i, b - j
    v = (u8[j, i] * (1 - f) + u8[j, i + 1] * f) * (1 - g) + (u8[j + 1, i] * (1 - f) + u8[j + 1, i + 1] * f) * g
    return np.where(inside, v / 255.0, 0.0)


def paper_under(layout):
    """The point of the paper's plane each pixel of bake-room.py's picture shows: (x, z), as its camera projects (orthographic: flat in x and z)."""
    (cx, cz), (w, h) = BR.SHOIN['sheet']['at'], BR.pixels(layout)
    at = lambda x, z: np.array(BR.project(np.array([x, BR.PAPER_Y, z], np.float64), layout), np.float64)
    zero = at(cx, cz)
    back = np.linalg.inv(np.stack([at(cx + 1, cz) - zero, at(cx, cz + 1) - zero], 1))
    col, row = np.meshgrid(np.arange(w) + .5, np.arange(h) + .5)
    d = np.stack([col - zero[0], row - zero[1]], -1) @ back.T
    return cx + d[..., 0], cz + d[..., 1]


def low_shoji():
    """Where the panorama looks at the leaves that stand shut beside the open window (room.js DAYLIGHT.low): 1 there, 0 elsewhere."""
    dirs, desk = equirect_dirs(PANO_H, PANO_W), BR.DESK_Y
    with np.errstate(divide='ignore', invalid='ignore'):
        away = BR.WINDOW_Z / dirs[..., 2]
        x, y = dirs[..., 0] * away, dirs[..., 1] * away
    return ((away > 0) & (x > float(BR.mm(BR.WALL_LEFT))) & (x < BR.SHOIN['window']['open'][0]) & (y > BR.SILL_Y) & (y < desk + float(BR.mm(BR.HEAD)))).astype(np.float64)


def comes_from(kind, vis_key, vis_indoor):
    """Of the light a level face at the box has with no sun or moon on it, the share through the open window, the share of the low shoji beside it and the share from
    all round (walls, ceiling), colour by colour; the rest is the high shoji's."""
    falls = (np.load(WORK / f'{kind}.npy') * (np.maximum(equirect_dirs(PANO_H, PANO_W)[..., 1], 0.0) * equirect_solid_angles(PANO_H, PANO_W))[..., None]).astype(np.float64)
    window, low, high = ((falls * seen[..., None]).sum((0, 1)) / falls.sum((0, 1)) for seen in (1 - vis_indoor, vis_indoor * low_shoji(), vis_key))
    return {'window': window, 'low': low, 'round': np.maximum(1 - window - low - high, 0)}


def sheet_fall(rest, seen):
    """How the sheet's light without the sun goes from 1 at its middle: a u + b v + c u^2 + d u v + e v^2, with u and v 1 at its edges. seen: the share of the sun's
    disc at each pixel; only what sees all of it or none counts, and the candlestick with its shade is left out as the fit's strays."""
    x, z = paper_under('wide')
    (cx, cz), (hw, hh) = BR.SHOIN['sheet']['at'], BR.SHOIN['sheet']['half']
    u, v = (x - cx) / hw, (z - cz) / hh
    use = (np.abs(u) < .9) & (np.abs(v) < .9) & ((seen < .01) | (seen > .99))
    u, v, y = u[use], v[use], (rest @ BR.LUMA)[use]
    terms, counts = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v], 1), np.ones(len(u))
    for _ in range(4):
        k = np.linalg.lstsq(terms * counts[:, None], y * counts, rcond=None)[0]
        off = np.abs(y - terms @ k)
        counts = (off < 3 * np.median(off) + 1e-9).astype(float)
    return k[1:] / k[0]


CLEAR_OF_SHEET = 25.  # plate units: past the paper's torn edge (bake-room.py PULL, 9) and the shade under it


def desk_front(a, seen, direct):
    """What the desk sends before the sheet, where the box's shadow leaves the paper, with no sun or moon on it. direct: what the whole disc adds there, by the wood's
    own colour. Far more of it than of the paper's is the room and the garden mirrored, which the box does not take away with the sun."""
    x, z = paper_under('wide')
    (cx, cz), (hw, hh) = BR.SHOIN['sheet']['at'], BR.SHOIN['sheet']['half']
    use = (z > cz + hh + CLEAR_OF_SHEET) & (np.abs(x - cx) < hw) & ((seen < .01) | (seen > .99))
    return np.median(a[use] - seen[use][:, None] * direct, 0)


def calibrate(season, time_of, slot, vis_key, vis_indoor):
    """One cell of box.json's calibration, and its sun picture: what room-probe.js shows the box by, so that the box and the room behind it are one
    picture. Developed as bake-room.py develops it (shown_as). sheet: what the middle of the sheet sends when no sun or moon falls on it, as exposed and
    for the day's white. over: how many times that the sun or the moon adds, where all of it is seen: sheet * over is what it adds, the paper being matt.
    desk: as sheet, of the desk before it, and under sun as over. matt: how much of that the wood itself sends; the rest it mirrors.
    window, low, round: where that light comes from (comes_from); by night the moon's.
    shojiUp (by day): the irradiance the high shoji's own light gives a level lid. fall (by day): sheet_fall."""
    light = 'day' if time_of == 'day' else 'moon'
    exposure, bend = BR.exposure_for(season, time_of, slot, check_script=False), BR.CURVE[time_of][0]
    balance = np.ones(3)
    if time_of == 'day':  # as adapted() does
        paper = BR.noon_paper(season, check_script=False)
        balance = BR.unsrgb(BR.paper_target('day') / 255) / paper
        balance *= (BR.LUMA @ paper) / (BR.LUMA @ (balance * paper))
    a = BR.traced(season, time_of, slot, 'wide', check_script=False)[..., :3]
    picture = sun_picture(season, light, slot)
    path = OUT / f'{season}.{light}.{slot}.sun.png'
    sun, sheet, rest, seen, on_desk = None, BR.sheet_middle(a, 'wide'), a, np.zeros(a.shape[:2]), np.zeros(3)
    if picture:
        u8, rect, data = picture
        _, irradiance, high, _ = BR.weather(season, light, slot)
        direct = paper_albedo(time_of) * irradiance * math.sin(high) / np.pi  # what the whole disc adds to what the paper sends
        on_desk = np.array(BR.SHOIN['desk']) * irradiance * math.sin(high) / np.pi
        seen = on_paper(*paper_under('wide'), u8, rect)
        rest = a - seen[..., None] * direct
        sheet = BR.sheet_middle(rest, 'wide')
        floor = .02 * BR.sheet_middle(a, 'wide')
        if (sheet < floor).any():
            print(f'WARNING {season} {light}.{slot}: the middle of the sheet sends less than the sun alone would give it ({sheet} + {direct})', flush=True)
            sheet = np.maximum(sheet, floor)
        replace(path, lambda to: to.write(data))
        sun = {'file': path.name, 'rect': [round(float(v), 3) for v in rect], 'light': [round(float(v), 6) for v in irradiance],
               'over': [round(float(v), 4) for v in direct / sheet]}
        print(f'sun {season} {light}.{slot}: {u8.shape[1]}x{u8.shape[0]} texels of {(rect[2] - rect[0]) / u8.shape[1]:.2f}, {len(data)} B, over={sun["over"]}', flush=True)
    else:
        path.unlink(missing_ok=True)  # left from an earlier bake
    desk = desk_front(a, seen, on_desk)
    matt = np.minimum(np.array(BR.SHOIN['desk']) / paper_albedo(time_of) * sheet / desk, 1)
    if sun:
        sun['desk'] = [round(float(v), 4) for v in on_desk / desk]
    cell = {'exposure': round(exposure, 6), 'sheet': [round(float(v), 6) for v in sheet * exposure * balance], 'desk': [round(float(v), 6) for v in desk * exposure * balance], 'matt': [round(float(v), 4) for v in matt], 'white': [round(float(v), 6) for v in balance],
            'curve': [round(float(v), 6) for v in (bend, BR.logarithm(*BR.CURVE[time_of]), BR.SHOULDER, BR.KEEP_HUE)], 'sun': sun,
            **{k: [round(float(v), 4) for v in share] for k, share in comes_from(f'{season}.{light}.{slot}', vis_key, vis_indoor).items()}}
    if time_of == 'day':
        parts, _ = lit_for(f'{season}.day.{slot}')
        up = np.maximum(equirect_dirs(PANO_H, PANO_W)[..., 1], 0.0) * equirect_solid_angles(PANO_H, PANO_W)
        cell['shojiUp'] = [round(float(v) * float((vis_key * up).sum()), 8) for v in key_glow_of(parts)]
        cell['fall'] = [round(float(v), 4) for v in sheet_fall(rest, seen)]
    return cell


def cells_of(keys):
    """The cells of calibration that go with these keys of MAPS: (season, day or night, slot)."""
    return [(season, part_of_day(light), slot) for season, light, slot in (cell_of(k) for k in keys if k != 'candle')]


def require_traced(keys):
    """Stops before any long work when bake-room.py's pictures for these keys are not all there."""
    for season, time_of, slot in cells_of(keys):
        for at in {slot} | ({BR.STEADY['day']} if time_of == 'day' else set()):
            BR.traced(season, time_of, at, 'wide', check_script=False)


def calibration(keys, vis_key, vis_indoor, into):
    """calibration[season][day|night][slot] for these keys, into the one given."""
    for season, time_of, slot in cells_of(keys):
        t = time.time()
        into.setdefault(season, {}).setdefault(time_of, {})[slot] = calibrate(season, time_of, slot, vis_key, vis_indoor)
        print(f'calibrated {season} {time_of}.{slot} {time.time() - t:.1f}s', flush=True)
    return into


def read_box():
    """The box.json there is, if it is of this site and in this format, else None."""
    path = OUT / 'box.json'
    if not path.exists():
        return None
    meta = json.loads(path.read_text('utf8'))
    return meta if meta['site'] == BR.SITE['digest'] and set(meta['maps']) <= set(MAPS) else None


def write_box(meta):
    replace(OUT / 'box.json', lambda to: to.write((json.dumps(meta, indent=1) + '\n').encode('utf8')))


def recalibrate(keys):
    """The calibration and the sun's pictures alone, into the box.json there is: the panoramas stay as they are."""
    meta = read_box()
    if meta is None:
        sys.exit(f'{OUT / "box.json"} is missing, or of another site or format: bake the panoramas first')
    require_traced(keys)
    vis_key, vis_indoor = pano_masks(build_room_scene(f'winter.day.{BR.STEADY["day"]}')[1])
    calibration(keys, vis_key, vis_indoor, meta['calibration'])
    write_box(meta)
    print(json.dumps(meta['calibration'], indent=1))


# ---- baking
def bake_all(keys, draft=False):
    t_all = time.time()
    WORK.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    keys = tuple(k for k in MAPS if k in keys)
    before = read_box()
    if before is None and keys != MAPS and OUT == OUT_SITE and (OUT / 'box.json').exists():
        sys.exit('box.json there is of another site or format: bake every key, or give --out')
    require_traced(keys)
    spp_table = DRAFT_SPP if draft else FULL_SPP
    bmin, bmax = room_bounds()
    dirs_center = equirect_dirs(PANO_H, PANO_W)
    domega = equirect_solid_angles(PANO_H, PANO_W)

    # Geometry masks are identical across all seasons and times (only paper albedo & emitters change).
    _, base_parts, _, _ = build_room_scene(f'winter.day.{BR.STEADY["day"]}')
    vis_key, vis_indoor = pano_masks(base_parts, sub=4)
    indoor_mask = vis_indoor > 0.5
    replace(WORK / 'masks.npz', lambda to: np.savez_compressed(to, vis_key=vis_key.astype(np.float32), vis_indoor=vis_indoor.astype(np.float32)))

    maps_meta = {} if before is None or keys == MAPS else dict(before['maps'])
    for kind in keys:
        t_kind = time.time()
        light = light_of(kind)
        spp = spp_table[light]
        scene, parts, geom_scene, key_glow = build_room_scene(kind)
        print(f'scene {kind} {time.time() - t_kind:.1f}s', flush=True)
        raw = trace_panorama(scene, geom_scene, spp, vis_indoor, vis_key, key_glow, label=kind)
        replace(WORK / f'{kind}.npy', lambda to: np.save(to, raw))

        # SH projection: in day, subtract direct emission of high shoji (key-paper) so diffuse light is not double-counted.
        if light == 'day':
            for_sh = np.maximum(raw.astype(np.float64) - vis_key[..., None] * key_glow[None, None, :], 0.0)
        else:
            for_sh = raw.astype(np.float64)
        sh = project_sh(for_sh, dirs_center, domega)

        u8, scales, knees, vmaxs, splits = encode_log1p(raw, indoor_mask=indoor_mask)
        out_path = OUT / f'{kind}.avif'
        save_avif(out_path, u8)
        maps_meta[kind] = {
            'file': out_path.name,
            'scale': [round(v, 8) for v in scales],
            'knee': [round(v, 6) for v in knees],
            'max': [round(v, 6) for v in vmaxs],
            'split': [round(v, 4) for v in splits],
            'sh': [[round(float(v), 6) for v in row] for row in sh],
        }
        print(f'  saved {out_path.name}: {out_path.stat().st_size} B (max={[round(v, 4) for v in vmaxs]}, split={splits[0]:.2f}) '
              f'key {time.time() - t_kind:.1f}s', flush=True)

    cells = {} if before is None or keys == MAPS else before['calibration']
    meta = {
        'site': BR.SITE['digest'],
        'units': f'plate units (1 unit = {BR.MM:.6f} mm); linear physical radiance matching scripts/bake-room.py (no tone curve, no adapted())',
        'mm_per_unit': round(float(BR.MM), 6),
        'origin': [round(float(v), 4) for v in ORIGIN],
        'box': {
            'min': [round(float(v), 4) for v in bmin],
            'max': [round(float(v), 4) for v in bmax],
        },
        'coords': {
            'handedness': 'right-handed',
            'axes': {
                '+x': 'right (toward wall-right)',
                '+y': 'up (toward ceiling)',
                '+z': 'toward viewer (wall-back)',
                '-z': 'toward window and garden',
            },
            'projection': 'equirectangular',
            'size': [PANO_W, PANO_H],
            'equirect_uv': 'matches three r186 equirectUv(dir): u = atan(dir.z, dir.x)/(2*pi) + 0.5, v = asin(dir.y)/pi + 0.5; image row 0 is v=1 (+y zenith, flipY=true)',
            'wrap': {'u': 'repeat', 'v': 'clamp'},
        },
        'encoding': {
            'format': 'avif',
            'bit_depth': 8,
            'subsampling': '4:4:4',
            'range': 'full',
            'transfer': 'log1p-piecewise-per-channel',
            'decode': 'Per channel c in {0,1,2} with t = u8[c] / 255: if t <= split[c]: linear = scale[c] * (exp((t / split[c]) * log(1 + knee[c] / scale[c])) - 1); else: linear = knee[c] * exp(((t - split[c]) / (1 - split[c])) * log(max[c] / knee[c])). When split[c] == 1 (day, candle), only the first branch applies. No sRGB/gamma conversion.',
            'browser_decode': "createImageBitmap(blob, {colorSpaceConversion: 'none'}) -> 2D canvas getImageData (top-down, row 0 = +y zenith) -> three 256-entry LUTs (R, G, B) via THREE.DataUtils.toHalfFloat -> new THREE.DataTexture(halfRGBA, 512, 256, THREE.RGBAFormat, THREE.HalfFloatType) with flipY=true, colorSpace=THREE.LinearSRGBColorSpace, wrapS=THREE.RepeatWrapping, wrapT=THREE.ClampToEdgeWrapping, mapping=THREE.EquirectangularReflectionMapping (note: DataTexture defaults to flipY=false, so flipY=true is required!)",
        },
        'sh': {
            'convention': 'three r186 SphericalHarmonics3 (9 x [r,g,b] orthonormal real SH; getIrradianceAt(n) yields cosine-convolved linear irradiance)',
            'excludes_key_shoji_direct_day': True,
            'note': 'day SH excludes direct emission of the left-wall high shoji (key-paper) so diffuse light is not double-counted with the daytime directional light; bounced light from key-paper remains in SH. moon keeps all moonlight (no moon directional light); candle excludes direct flame emission.',
        },
        'compose': {
            'day': '<season>.day.<slot>',
            'night': '<season>.moon.<slot> + candleProgress * candle',
        },
        'calibration': calibration(keys, vis_key, vis_indoor, cells),
        'maps': {k: maps_meta[k] for k in MAPS if k in maps_meta},
    }
    write_box(meta)
    total_bytes = sum(p.stat().st_size for p in OUT.iterdir() if p.is_file())
    print(f'done ({("draft" if draft else "full")}) in {time.time() - t_all:.1f}s; total={total_bytes} B ({total_bytes / 1024:.1f} KB)', flush=True)


# ---- verification (--check)
def direct_upward_irradiance(scene, geom_scene=None, n_samples=IRRAD_SAMPLES, seed=77):
    """Directly path-trace upward irradiance at ORIGIN using cosine-weighted hemisphere sampling in float64 batches."""
    integrator = mi.load_dict({'type': 'path', 'max_depth': BR.DEPTH})
    batch = 65536
    n_batches = max(1, (n_samples + batch - 1) // batch)
    acc = np.zeros(3, np.float64)
    total = 0
    for b in range(n_batches):
        m = min(batch, n_samples - total)
        sampler = mi.load_dict({'type': 'independent'})
        sampler.seed(seed + b * 1009, m)
        local = mi.warp.square_to_cosine_hemisphere(sampler.next_2d())
        # local has +z up; map to world +y up: (x, z, -y) -> y = local.z >= 0
        world_d = mi.Vector3f(local.x, local.z, -local.y)
        if geom_scene is not None:
            d_np = np.stack([np.array(world_d.x), np.array(world_d.y), np.array(world_d.z)], axis=-1).astype(np.float32)
            o_np = np.broadcast_to(ORIGIN.astype(np.float32), (m, 3)).copy()
            new_o, active = advance_past_flame(geom_scene, o_np, d_np)
            ray = mi.Ray3f(mi.Point3f(new_o[:, 0], new_o[:, 1], new_o[:, 2]), world_d)
            L = integrator.sample(scene, sampler, ray)[0]
            arr = np.nan_to_num(np.array(L).reshape(3, -1).T.astype(np.float64), nan=0.0, posinf=0.0, neginf=0.0)
            arr[~active] = 0.0
        else:
            ray = mi.Ray3f(mi.Point3f(float(ORIGIN[0]), float(ORIGIN[1]), float(ORIGIN[2])), world_d)
            L = integrator.sample(scene, sampler, ray)[0]
            arr = np.nan_to_num(np.array(L).reshape(3, -1).T.astype(np.float64), nan=0.0, posinf=0.0, neginf=0.0)
        acc += arr.sum(axis=0)
        total += m
    # Cosine-weighted pdf = cos(theta)/pi, so E = pi * E[L]
    return np.pi * (acc / total)


def fibonacci_hemisphere(n, el_min_deg=5.0, el_max_deg=85.0):
    """Uniformly distributed upward directions between el_min_deg and el_max_deg."""
    i = np.arange(n, dtype=np.float64) + 0.5
    s_min, s_max = math.sin(math.radians(el_min_deg)), math.sin(math.radians(el_max_deg))
    y = s_min + (s_max - s_min) * (i / n)
    r = np.sqrt(np.maximum(1.0 - y * y, 0.0))
    phi = i * (2.0 * np.pi / ((1.0 + math.sqrt(5.0)) / 2.0) ** 2)
    return np.stack([r * np.cos(phi), y, r * np.sin(phi)], axis=-1)


PROBED = f'winter.day.{BR.STEADY["day"]}'  # the map the parallax correction is checked on


def check_parallax(meta, decoded_day):
    """Compare box-projected vs uncorrected panorama lookup against direct ray tracing at lid center + 4 corners."""
    bmin = np.array(meta['box']['min'], np.float64)
    bmax = np.array(meta['box']['max'], np.float64)
    hw, hh = lid_rim()
    pts = np.array([
        [0.0, 0.0, 0.0],
        [-hw, 0.0, -hh],
        [hw, 0.0, -hh],
        [-hw, 0.0, hh],
        [hw, 0.0, hh],
    ], np.float64)
    dirs_one = fibonacci_hemisphere(PARALLAX_RAYS_PER_PT)
    P = np.repeat(pts, len(dirs_one), axis=0)
    D = np.tile(dirs_one, (len(pts), 1))

    scene, parts, geom_scene, _ = build_room_scene(PROBED)
    L_direct = trace_rays(scene, P, D, PARALLAX_SPP, geom_scene=geom_scene, seed=313)

    # Classify each ray: indoor wall/shoji/window-frame vs outside (through open window to env/eaves).
    geom_all = {k: {m: v for m, v in spec.items() if m != 'emitter'} for k, spec in parts.items()}
    geom_indoor = {k: v for k, v in geom_all.items() if k != 'eaves' and not k.startswith('garden-')}
    geom_window_wall = {k: v for k, v in geom_indoor.items() if k.startswith(('shoji-', 'wall', 'post', 'head', 'sill')) and k not in ('wall-left', 'wall-right', 'wall-back')}
    sc_all = mi.load_dict({'type': 'scene', **geom_all})
    sc_in = mi.load_dict({'type': 'scene', **geom_indoor})
    sc_win = mi.load_dict({'type': 'scene', **geom_window_wall})
    ray = mi.Ray3f(mi.Point3f(P[:, 0].astype(np.float32), P[:, 1].astype(np.float32), P[:, 2].astype(np.float32)),
                   mi.Vector3f(D[:, 0].astype(np.float32), D[:, 1].astype(np.float32), D[:, 2].astype(np.float32)))
    si_all, si_in, si_win = sc_all.ray_intersect(ray), sc_in.ray_intersect(ray), sc_win.ray_intersect(ray)
    t_all = np.where(np.array(si_all.is_valid()), np.array(si_all.t), np.inf)
    t_in = np.where(np.array(si_in.is_valid()), np.array(si_in.t), np.inf)
    t_win = np.where(np.array(si_win.is_valid()), np.array(si_win.t), np.inf)
    is_indoor = np.isfinite(t_in) & (t_in <= t_all + 1e-2)
    is_outside = ~is_indoor
    # Rays hitting the window-plane zone (shoji, window frame/sill/post/head, or exiting through the opening)
    # Also separate corners-only (since at center P=ORIGIN, corrected == uncorrected).
    is_corner = np.arange(len(P)) >= len(dirs_one)
    is_window_plane_wall = np.isfinite(t_win) & (t_win <= t_all + 1e-2)

    D_corr = box_project(P, D, bmin, bmax, ORIGIN)
    L_corr = sample_equirect(decoded_day, D_corr)
    L_uncorr = sample_equirect(decoded_day, D)

    y_dir = L_direct @ BR.LUMA
    y_corr = L_corr @ BR.LUMA
    y_uncorr = L_uncorr @ BR.LUMA
    denom = np.maximum(y_dir, 1e-4)
    err_corr = np.abs(y_corr - y_dir) / denom
    err_uncorr = np.abs(y_uncorr - y_dir) / denom

    def stats(mask):
        if not mask.any():
            return {'count': 0}
        return {
            'count': int(mask.sum()),
            'corrected_p50_pct': round(float(np.median(err_corr[mask]) * 100.0), 2),
            'corrected_p90_pct': round(float(np.percentile(err_corr[mask], 90) * 100.0), 2),
            'uncorrected_p50_pct': round(float(np.median(err_uncorr[mask]) * 100.0), 2),
            'uncorrected_p90_pct': round(float(np.percentile(err_uncorr[mask], 90) * 100.0), 2),
        }

    # Also test window_z sensitivity for diagnostics (WINDOW_Z vs WINDOW_Z - deep/2 vs WINDOW_Z - mm(22))
    return {
        'scene': PROBED,
        'points': [[round(float(v), 1) for v in p] for p in pts],
        'rays_per_point': PARALLAX_RAYS_PER_PT,
        'wall_all_5pts': stats(is_indoor),
        'wall_center_only': stats(is_indoor & ~is_corner),
        'wall_corners_only': stats(is_indoor & is_corner),
        'window_shoji_wall_corners': stats(is_window_plane_wall & is_corner),
        'outside_all_5pts': stats(is_outside),
        'outside_corners_only': stats(is_outside & is_corner),
    }


def render_flat_lid_mirror(meta, decoded_day):
    """Render the flat lid (y=0) as a perfect mirror seen from the site's orthographic camera:
    returns (uncorrected_rgb, corrected_rgb, direct_rgb, mask) of shape (MIRROR_H, MIRROR_W, 3)."""
    bmin = np.array(meta['box']['min'], np.float64)
    bmax = np.array(meta['box']['max'], np.float64)
    hw, hh = lid_rim()
    # Project the 4 corners of the lid onto (RIGHT, UP) to tightly frame the lid.
    corners = np.array([[-hw, 0, -hh], [hw, 0, -hh], [hw, 0, hh], [-hw, 0, hh]], np.float64)
    cu, cv = corners @ BR.RIGHT, corners @ BR.UP
    pad = 1.08
    half_u = max(abs(cu.min()), abs(cu.max())) * pad
    half_v = max(abs(cv.min()), abs(cv.max())) * pad
    aspect = MIRROR_W / MIRROR_H
    if half_u / half_v > aspect:
        half_v = half_u / aspect
    else:
        half_u = half_v * aspect

    u = ((np.arange(MIRROR_W) + 0.5) / MIRROR_W - 0.5) * 2.0 * half_u
    v = (0.5 - (np.arange(MIRROR_H) + 0.5) / MIRROR_H) * 2.0 * half_v
    uu, vv = np.meshgrid(u, v)
    # Ray from camera plane through (uu, vv) along BR.VIEW intersects y = 0:
    # P = uu * RIGHT + vv * UP + t * VIEW, P.y = 0 => t = -(uu * RIGHT.y + vv * UP.y) / VIEW.y
    O_plane = uu[..., None] * BR.RIGHT + vv[..., None] * BR.UP
    t = -O_plane[..., 1] / BR.VIEW[1]
    P = O_plane + t[..., None] * BR.VIEW
    on_lid = (np.abs(P[..., 0]) <= hw) & (np.abs(P[..., 2]) <= hh)

    # Mirror reflection of BR.VIEW off flat lid normal (0, 1, 0):
    R = np.array([BR.VIEW[0], -BR.VIEW[1], BR.VIEW[2]], np.float64)
    R /= np.linalg.norm(R)

    P_hit = P[on_lid]
    D_hit = np.broadcast_to(R, P_hit.shape).copy()
    D_corr = box_project(P_hit, D_hit, bmin, bmax, ORIGIN)

    img_uncorr = np.zeros((MIRROR_H, MIRROR_W, 3), np.float32)
    img_corr = np.zeros((MIRROR_H, MIRROR_W, 3), np.float32)
    img_direct = np.zeros((MIRROR_H, MIRROR_W, 3), np.float32)

    img_uncorr[on_lid] = sample_equirect(decoded_day, D_hit).astype(np.float32)
    img_corr[on_lid] = sample_equirect(decoded_day, D_corr).astype(np.float32)

    scene, _, geom_scene, _ = build_room_scene(PROBED)
    img_direct[on_lid] = trace_rays(scene, P_hit, D_hit, MIRROR_SPP, geom_scene=geom_scene, seed=555)
    return img_uncorr, img_corr, img_direct, on_lid


def tone_preview(rgb, exposure):
    """Simple Reinhard + sRGB preview curve solely for box-sheet.png (never used on saved data)."""
    x = np.maximum(rgb * exposure, 0.0)
    y = x / (1.0 + x)
    s = np.where(y <= 0.0031308, 12.92 * y, 1.055 * np.maximum(y, 1e-9) ** (1.0 / 2.4) - 0.055)
    return np.clip(s * 255.0 + 0.5, 0, 255).astype(np.uint8)


def write_sheet(decoded_maps, mirror_imgs):
    """Write box-sheet.png: the decoded panoramas, a season a row, + bottom row comparing flat-lid mirror (Uncorrected | Parallax-Corrected | Direct Ray Trace)."""
    cell_w, cell_h, lbl = 384, 192, 22
    gap = 8
    cols = max((len(MAPS) - 1) // len(SEASONS), 3)
    lines = math.ceil(len(decoded_maps) / cols)
    m_uncorr, m_corr, m_direct, on_lid = mirror_imgs
    # Match mirror cell width to the 3-column sheet width
    mw = cell_w
    mh = round(mw * MIRROR_H / MIRROR_W)
    sheet_w = cols * cell_w + (cols + 1) * gap
    sheet_h = lines * (cell_h + lbl + gap) + (mh + lbl + gap) + gap
    sheet = Image.new('RGB', (sheet_w, sheet_h), (28, 28, 32))
    draw = ImageDraw.Draw(sheet)

    for idx, kind in enumerate(decoded_maps):
        r, c = divmod(idx, cols)
        x0 = gap + c * (cell_w + gap)
        y0 = gap + r * (cell_h + lbl + gap)
        arr = decoded_maps[kind]
        med = max(float(np.percentile(arr @ BR.LUMA, 75)), 1e-5)
        exp = 0.55 / med
        im = Image.fromarray(tone_preview(arr, exp), 'RGB').resize((cell_w, cell_h), Image.LANCZOS)
        sheet.paste(im, (x0, y0 + lbl))
        draw.text((x0 + 4, y0 + 4), f'{kind}  (exp={exp:.2f}, max={arr.max():.2f})', fill=(235, 235, 235))

    # Bottom row: flat lid mirror comparison (shared exposure across all 3!)
    med_m = max(float(np.median((m_direct[on_lid]) @ BR.LUMA)), 1e-5)
    exp_m = 0.65 / med_m
    y_bot = gap + lines * (cell_h + lbl + gap)
    bg = np.array([28, 28, 32], np.uint8)
    for idx, (title, arr) in enumerate((
        (f'flat lid mirror: UNCORRECTED ({PROBED})', m_uncorr),
        (f'flat lid mirror: PARALLAX-CORRECTED ({PROBED})', m_corr),
        (f'flat lid mirror: DIRECT PATH TRACE ({PROBED})', m_direct),
    )):
        x0 = gap + idx * (mw + gap)
        vis = tone_preview(arr, exp_m)
        vis[~on_lid] = bg
        im = Image.fromarray(vis, 'RGB').resize((mw, mh), Image.LANCZOS)
        sheet.paste(im, (x0, y_bot + lbl))
        draw.text((x0 + 4, y_bot + 4), title, fill=(255, 230, 170))

    sheet_path = WORK / 'box-sheet.png'
    sheet.save(sheet_path)
    return sheet_path


def run_check():
    box_json = OUT / 'box.json'
    if not box_json.exists():
        sys.exit(f'missing {box_json}: run bake-box-room.py first')
    if not (WORK / 'masks.npz').exists():
        sys.exit(f'missing {WORK / "masks.npz"}: run bake-box-room.py first')
    meta = json.loads(box_json.read_text('utf8'))
    masks = np.load(WORK / 'masks.npz')
    vis_key = masks['vis_key'].astype(np.float64)
    vis_indoor = masks['vis_indoor'].astype(np.float64)
    dirs = equirect_dirs(PANO_H, PANO_W)
    domega = equirect_solid_angles(PANO_H, PANO_W)
    up_weight = np.maximum(dirs[..., 1], 0.0) * domega  # (H, W)

    decoded_maps = {}
    irradiance_report = {}
    encoding_report = {}
    sh_report = {}

    for kind in (k for k in MAPS if k in meta['maps']):
        entry = meta['maps'][kind]
        raw = np.load(WORK / f'{kind}.npy').astype(np.float64)
        dec = load_decoded(OUT / entry['file'], entry).astype(np.float64)
        decoded_maps[kind] = dec

        # 1. Irradiance conservation: decoded panorama integral vs direct Mitsuba trace at ORIGIN
        scene, parts, geom_scene, key_glow = build_room_scene(kind)
        E_pano = (dec * up_weight[..., None]).sum((0, 1))
        E_raw = (raw * up_weight[..., None]).sum((0, 1))
        E_dir = direct_upward_irradiance(scene, geom_scene)
        luma_pano = float(E_pano @ BR.LUMA)
        luma_raw = float(E_raw @ BR.LUMA)
        luma_dir = float(E_dir @ BR.LUMA)
        rel_luma = abs(luma_pano - luma_dir) / max(luma_dir, 1e-9) * 100.0
        rel_rgb = ((E_pano - E_dir) / np.maximum(E_dir, 1e-9) * 100.0)
        rel_raw_dir = ((E_raw - E_dir) / np.maximum(E_dir, 1e-9) * 100.0)
        rel_enc_bias = ((E_pano - E_raw) / np.maximum(E_raw, 1e-9) * 100.0)
        rel_rgb_max = float(np.max(np.abs(rel_rgb)))
        irradiance_report[kind] = {
            'pano_luma': round(luma_pano, 6),
            'raw_luma': round(luma_raw, 6),
            'direct_luma': round(luma_dir, 6),
            'diff_luma_pct': round(rel_luma, 3),
            'diff_rgb_pct': [round(float(v), 3) for v in rel_rgb],
            'raw_vs_direct_rgb_pct': [round(float(v), 3) for v in rel_raw_dir],
            'enc_vs_raw_rgb_pct': [round(float(v), 3) for v in rel_enc_bias],
            'diff_rgb_max_pct': round(rel_rgb_max, 3),
            'pass_3pct': bool(rel_luma <= 3.0 and rel_rgb_max <= 3.0),
        }

        # SH sanity: compare SH irradiance at +Y against expected (excluding key-paper direct emission in day)
        sh_E = sh_irradiance_at(entry['sh'], [0.0, 1.0, 0.0])
        if light_of(kind) == 'day':
            expected_E = ((np.maximum(raw - vis_key[..., None] * key_glow[None, None, :], 0.0)) * up_weight[..., None]).sum((0, 1))
        else:
            expected_E = E_raw
        sh_diff = abs(float(sh_E @ BR.LUMA) - float(expected_E @ BR.LUMA)) / max(float(expected_E @ BR.LUMA), 1e-9) * 100.0
        sh_report[kind] = {
            'sh_up_luma': round(float(sh_E @ BR.LUMA), 6),
            'expected_up_luma': round(float(expected_E @ BR.LUMA), 6),
            'diff_pct': round(sh_diff, 3),
        }

        # 2. Encoding loss: bright (high shoji) vs dark (darkest corner of indoor room)
        y_raw = raw @ BR.LUMA
        y_dec = dec @ BR.LUMA
        rel_err = np.abs(y_dec - y_raw) / np.maximum(y_raw, 1e-9)
        key_mask = vis_key > 0.9
        indoor_pos = (vis_indoor > 0.9) & (y_raw > 1e-9)
        dark_thresh = float(np.percentile(y_raw[indoor_pos], 5.0))
        dark_mask = indoor_pos & (y_raw <= dark_thresh)
        bright_top = indoor_pos & (y_raw >= float(np.percentile(y_raw[indoor_pos], 99.0)))
        bright_mask = key_mask if light_of(kind) == 'day' else (key_mask if key_mask.any() and light_of(kind) == 'moon' else bright_top)

        def err_stats(m):
            e = rel_err[m] * 100.0
            return {
                'pixels': int(m.sum()),
                'mean_luma': round(float(y_raw[m].mean()), 6),
                'p50_pct': round(float(np.median(e)), 3),
                'p95_pct': round(float(np.percentile(e, 95)), 3),
                'mean_pct': round(float(e.mean()), 3),
            }

        encoding_report[kind] = {
            'bright_high_shoji' if not kind == 'candle' else 'bright_top1pct': err_stats(bright_mask),
            'dark_corner_bottom5pct': err_stats(dark_mask),
            'all_indoor': err_stats(indoor_pos),
        }

    # 3. Parallax correction check + flat lid mirror render
    if PROBED not in decoded_maps:
        sys.exit(f'--check needs {PROBED} baked')
    parallax_report = check_parallax(meta, decoded_maps[PROBED])
    mirror_imgs = render_flat_lid_mirror(meta, decoded_maps[PROBED])
    m_uncorr, m_corr, m_direct, on_lid = mirror_imgs
    y_md = m_direct[on_lid] @ BR.LUMA
    y_mc = m_corr[on_lid] @ BR.LUMA
    y_mu = m_uncorr[on_lid] @ BR.LUMA
    parallax_report['flat_lid_mirror'] = {
        'corrected_p50_pct': round(float(np.median(np.abs(y_mc - y_md) / np.maximum(y_md, 1e-4)) * 100.0), 2),
        'corrected_p90_pct': round(float(np.percentile(np.abs(y_mc - y_md) / np.maximum(y_md, 1e-4), 90) * 100.0), 2),
        'uncorrected_p50_pct': round(float(np.median(np.abs(y_mu - y_md) / np.maximum(y_md, 1e-4)) * 100.0), 2),
        'uncorrected_p90_pct': round(float(np.percentile(np.abs(y_mu - y_md) / np.maximum(y_md, 1e-4), 90) * 100.0), 2),
    }

    sheet_path = write_sheet(decoded_maps, mirror_imgs)

    # 4. File sizes
    files = sorted(p for p in OUT.iterdir() if p.is_file())
    sizes = {p.name: p.stat().st_size for p in files}
    total_bytes = sum(sizes.values())

    report = {
        'site': meta['site'],
        'site_matches': meta['site'] == BR.SITE['digest'],
        'irradiance_conservation': irradiance_report,
        'irradiance_all_pass_3pct': all(v['pass_3pct'] for v in irradiance_report.values()),
        'sh_check': sh_report,
        'parallax_correction': parallax_report,
        'encoding_loss': encoding_report,
        'files': {
            'by_file_bytes': sizes,
            'total_bytes': total_bytes,
            'total_kb': round(total_bytes / 1024.0, 2),
            'limit_kb': round(SIZE_LIMIT_BYTES / 1024.0, 2),
            'pass_size': total_bytes <= SIZE_LIMIT_BYTES,
            'pass_sun_bytes': all(v <= SUN_BYTES for k, v in sizes.items() if k.endswith('.sun.png')),
        },
        'sheet': str(sheet_path.relative_to(ROOT)).replace('\\', '/'),
    }
    text = json.dumps(report, indent=2)
    replace(WORK / 'check.json', lambda to: to.write((text + '\n').encode('utf8')))
    print(text)
    if not (report['site_matches'] and report['irradiance_all_pass_3pct'] and report['files']['pass_size'] and report['files']['pass_sun_bytes']):
        sys.exit(1)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--draft', action='store_true', help='low-sample fast bake (< 1 min)')
    parser.add_argument('--calibration', action='store_true', help='only work out the calibration and the sun pictures again')
    parser.add_argument('--check', action='store_true', help='verify saved maps and write box-sheet.png')
    parser.add_argument('--keys', help=f'only these maps, comma separated, of {", ".join(MAPS[:3])} ... {MAPS[-1]}')
    parser.add_argument('--out', type=Path, help='where the maps and box.json go (from the repository); the site\'s own folder if not given')
    args = parser.parse_args()
    keys = tuple(args.keys.split(',')) if args.keys else MAPS
    if set(keys) - set(MAPS):
        parser.error(f'unknown keys: {sorted(set(keys) - set(MAPS))}')
    if args.out:
        global OUT
        OUT = (ROOT / args.out).resolve()
    if args.check:
        run_check()
    elif args.calibration:
        recalibrate(keys)
    else:
        bake_all(keys, draft=args.draft)


if __name__ == '__main__':
    main()
