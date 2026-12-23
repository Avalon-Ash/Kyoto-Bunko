"""Bakes the light that does not move into a ward's relief atlas (docs/plans/2026-12-23-light-first.md): python scripts/bake-light.py <ward>[-<season>] <source folder> [samples]

The room's window, its sky and what gold, silver and lacquer throw on each other are path traced with Mitsuba 3 (pip install mitsuba;
NVIDIA GPU) over the relief's own heights. The camera is fixed, so what a point sends back is worked out towards it, metal included.
Room, view and the places of the pieces are read from the site (scripts/relief-places.mjs); the visitor's lamp stays live.
Writes reliefs/<ward>-light.avif, three planes one under another, each value stored as its square root:
  the atlas's first plane at half size: light thrown by other surfaces (R, G, B), over BAKED_LIGHT.max (room-env.js);
  the same layout: the share of the sky each point sees (R);
  the lid at BAKED_LIGHT.lidTexel texels a unit: thrown light in its left half, the sky it sees in its right.
"""
import json, subprocess, sys
from pathlib import Path

import drjit as dr
import mitsuba as mi
import numpy as np
from PIL import Image

mi.set_variant('cuda_ad_rgb')
ROOT = Path(__file__).resolve().parent.parent
RELIEFS = ROOT / 'src/studies/toji/plate/reliefs'
DEPTH = 10             # bounces followed
OFF = .15              # plate units a ray starts off its surface
SHARP = .7             # texels of smoothing left on the height (the live mesh has MESH_SIGMA)
RIM = 3                # texels in from an outline over which the picture's height falls to the ground: held up, or the edge hangs in icicles
# Reflectance and roughness (alpha) of what each class is, after mat.js: ground gold, a drawn line, silver, black lacquer, paper, rock powder.
GOLD, SILVER, LACQUER, PAPER = (.96, .70, .31), (.80, .81, .79), (.020, .013, .010), (.42, .24, .10)
GROUND = (.30, .12, .035)  # nashiji seen as one colour
VIEW_FAR = 1500.


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def baker():
    """build-reliefs.py as a module, with its height kept sharp."""
    path = ROOT / 'scripts/build-reliefs.py'
    code = path.read_text('utf8').replace('main(*sys.argv[1:3])', '').replace('low = blur(H, MESH_SIGMA)', f'low = blur(H, {SHARP})')
    scope = {'__file__': str(path), '__name__': 'build_reliefs'}
    exec(compile(code, str(path), 'exec'), scope)
    return scope


def write_ply(path, V, F):
    head = f'ply\nformat binary_little_endian 1.0\nelement vertex {len(V)}\nproperty float x\nproperty float y\nproperty float z\nelement face {len(F)}\nproperty list uchar int vertex_indices\nend_header\n'
    rows = np.zeros(len(F), dtype=[('n', 'u1'), ('i', '<i4', 3)])
    rows['n'], rows['i'] = 3, F
    path.write_bytes(head.encode() + V.astype('<f4').tobytes() + rows.tobytes())


def room(site):
    """The room of room.js as the pieces mirror it (room-env.js), with the ambient light laid under it."""
    r, env, h, w = site['room'], site['env'], 256, 512
    v, u = np.meshgrid((np.arange(h) + .5) / h, (np.arange(w) + .5) / w, indexing='ij')
    th, ph = v * np.pi, u * 2 * np.pi
    D = np.stack([np.sin(th) * np.sin(ph), np.cos(th), -np.sin(th) * np.cos(ph)], -1)
    key = np.array(r['keyDir']) / np.linalg.norm(r['keyDir'])
    up = smooth(r['sky']['horizon'], 1, D[..., 1])[..., None]
    win = smooth(r['window']['edge']['sharp'], 1, D @ key)[..., None]
    sky = np.array(r['amb']['day']) * (r['sky']['floor'] + r['sky']['zenith'] * up * up)
    img = env['gain']['day'] * env['scale'] * (env['fill'] * sky + np.array(r['key']['day']) * win * r['window']['gain']['sharp'])
    return mi.Bitmap((img + r['direct']['ambient']['day']['intensity'] / np.pi).astype(np.float32)), key


def main(name, folder, spp=256):
    ward, _, season = name.partition('-')
    site = json.loads(subprocess.run(['node', str(ROOT / 'scripts/relief-places.mjs'), f'W_{ward.upper()}', *([season] if season else [])], capture_output=True, text=True, check=True).stdout)
    LIGHT_MAX, LID_TEXEL = site['light']['max'], site['light']['lidTexel']
    B, sheets, tmp = baker(), {}, ROOT / '.shots/bake' / name
    tmp.mkdir(parents=True, exist_ok=True)
    read = lambda n: json.loads((RELIEFS / f'{n}.json').read_text('utf8'))
    specs = read(ward)
    for piece, changes in (read(name) if season else {}).items():
        specs[piece] = changes and {k: v for k, v in {**specs[piece], **changes}.items() if v is not None}
    tiles = json.loads('{' + (RELIEFS / f'{name}.js').read_text('utf8').split('{', 1)[1].rsplit('}', 1)[0].rstrip().rstrip(',') + '}')
    W, H3 = Image.open(RELIEFS / f'{name}.avif').size
    aw, ah = W // 2, H3 // 6  # half size
    meshes, points = {}, []
    for piece, t in tiles.items():
        u, v, du, dv = t['tile']
        part = next((p for p in site['parts'] if p['tile'][0] == u and v - 1e-6 <= p['tile'][1] < v + dv), None)
        if part is None or t.get('powder') or part['flits']:  # powder lies flush; a bird is now on one tree, now on another
            continue
        # The whole piece's place, from any one of its storeys.
        x, z, w, h = part['rect']
        scale = h / part['tile'][3]
        top, height = z - (part['tile'][1] - v) * scale, dv * scale
        lift = min(layer[2] for layer in part['layers'])
        (p0, p1, p2), _ = (b := B['piece'](Path(folder), piece, specs[piece], sheets))['planes'], b['meta']
        cover, high, line = np.dstack([p1, p2[..., 1:]]), p2[..., 0], p0[..., 2]
        solid = cover.sum(-1) > .5
        core = B['spread'](solid.astype(np.float32), RIM, np.minimum) > .5
        high = np.where(solid & ~core, np.maximum(high, B['spread'](high * core, RIM + 1, np.maximum) * .8), high)
        th, tw = high.shape
        X, Z = np.meshgrid(x + (np.arange(tw) + .5) / tw * w, top + (np.arange(th) + .5) / th * height)
        P = np.stack([X, high * part['rise'] + lift, Z], -1)
        idx = np.arange(th * tw).reshape(th, tw)
        quad = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1)
        ok = solid[:-1, :-1] & solid[1:, :-1] & solid[1:, 1:] & solid[:-1, 1:]
        kind = np.array(['gold', 'silver', 'lacquer', 'paper', 'silver'], dtype=object)[cover.argmax(-1)]
        if 'rock' in str(specs[piece]['mats'].get('dark')):
            kind[cover.argmax(-1) == 2] = 'rock'
        metal = (kind == 'gold') | (kind == 'rock')
        kind[metal & (line > .62)], kind[metal & (line < .28)] = 'line', 'lacquer'
        for k in set(kind[solid]):
            q = quad[ok & (kind[:-1, :-1] == k)]
            if len(q):
                used, inv = np.unique(np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), return_inverse=True)
                meshes.setdefault(k, []).append((P.reshape(-1, 3)[used], inv.reshape(-1, 3)))
        # Every half-size texel of the tile, and where it lies.
        x0, y0, nx, ny = round(u * aw), round(v * 3 * ah), round(du * aw), round(dv * 3 * ah)
        iy, ix = np.minimum(((np.arange(ny) + .5) / ny * th).astype(int), th - 1), np.minimum(((np.arange(nx) + .5) / nx * tw).astype(int), tw - 1)
        points.append((x0, y0, P[iy][:, ix], solid[iy][:, ix]))

    two = lambda b: {'type': 'twosided', 'b': b}
    rgb = lambda c: {'type': 'rgb', 'value': [float(v) for v in c]}
    metal = lambda c, a: {'type': 'roughconductor', 'material': 'none', 'specular_reflectance': rgb(c), 'alpha': a}
    coat = lambda c, a: {'type': 'roughplastic', 'diffuse_reflectance': rgb(c), 'int_ior': 1.5, 'alpha': a}
    looks = {'gold': two(metal(GOLD, .17)), 'line': two(metal(GOLD, .07)), 'silver': two(metal(SILVER, .12)), 'lacquer': two(coat(LACQUER, .05)), 'paper': two({'type': 'diffuse', 'reflectance': rgb(PAPER)}),
             'rock': two({'type': 'blendbsdf', 'weight': .45, 'a': coat((.05, .03, .015), .08), 'b': metal(GOLD, .3)})}
    ground = two({'type': 'principled', 'base_color': rgb(GROUND), 'metallic': .5, 'roughness': .5, 'clearcoat': .6, 'clearcoat_gloss': .9})
    clay = two({'type': 'diffuse', 'reflectance': rgb((1., 1., 1.))})
    light, key = room(site)
    half = [float(v) for v in site['half']]
    for k, l in meshes.items():
        n, Vs, Fs = 0, [], []
        for V, F in l:
            Vs.append(V); Fs.append(F + n); n += len(V)
        write_ply(tmp / f'{k}.ply', np.concatenate(Vs), np.concatenate(Fs))

    def scene(white):
        lamp = {'env': {'type': 'constant', 'radiance': 1.}} if white else {
            'env': {'type': 'envmap', 'bitmap': light},
            'key': {'type': 'directional', 'direction': [float(-v) for v in key], 'irradiance': rgb(np.array(site['room']['key']['day']) * site['room']['direct']['key']['day']['intensity'])}}
        return mi.load_dict({'type': 'scene', **lamp, 'lid': {'type': 'rectangle', 'to_world': mi.ScalarTransform4f().rotate([1, 0, 0], -90).scale([*half, 1]), 'b': clay if white else ground},
                             **{k: {'type': 'ply', 'filename': str(tmp / f'{k}.ply'), 'b': clay if white else looks[k]} for k in meshes}})

    view = np.array(site['view'], float) / np.linalg.norm(site['view'])
    real, white = scene(False), scene(True)

    def seen(sc, P, depth, seed):
        """What each point sends towards the camera, averaged over the samples."""
        n, per, total = len(P), 32, 0.
        integrator = mi.load_dict({'type': 'path', 'max_depth': depth, 'rr_depth': 32})
        for k in range(max(1, spp // per)):
            sampler = mi.load_dict({'type': 'independent'})
            sampler.seed(seed + k, n * per)
            i = dr.arange(mi.UInt32, n * per) // per
            o = dr.gather(mi.Point3f, mi.Point3f(*(P + view * OFF).T.astype(np.float32)), i)
            got = integrator.sample(sc, sampler, mi.Ray3f(o, mi.Vector3f(*[float(-v) for v in view])))[0]
            out = dr.zeros(mi.Color3f, n)
            dr.scatter_add(out, got, i)
            total = total + np.array(out).reshape(3, -1).T / per
        return total / max(1, spp // per)

    def baked(P):
        flat = P.reshape(-1, 3)
        thrown = seen(real, flat, DEPTH, 1) - seen(real, flat, 2, 1)
        sky = seen(white, flat, 2, 1)[:, :1]
        return [np.clip(a, 0, None).reshape(*P.shape[:2], -1).astype(np.float32) for a in (thrown, sky)]

    def calm(a):
        """Takes the sampling noise out."""
        h, w = a.shape[:2]
        if min(h, w) < 32:
            return a
        return np.array(mi.OptixDenoiser(input_size=[w, h])(mi.TensorXf(np.repeat(a, 3, 2) if a.shape[2] == 1 else a)))[..., :a.shape[2]]

    thrown, sky = np.zeros((ah, aw, 3), np.float32), np.ones((ah, aw, 1), np.float32)
    for x0, y0, P, solid in points:
        t, s = (calm(a) for a in baked(P))
        ny, nx = P.shape[:2]
        thrown[y0:y0 + ny, x0:x0 + nx], sky[y0:y0 + ny, x0:x0 + nx] = t * solid[..., None], np.where(solid[..., None], s, 1)
    lw, lh = round(2 * half[0] * LID_TEXEL), round(2 * half[1] * LID_TEXEL)
    X, Z = np.meshgrid((np.arange(lw) + .5) / LID_TEXEL - half[0], (np.arange(lh) + .5) / LID_TEXEL - half[1])
    lid_thrown, lid_sky = (calm(a) for a in baked(np.stack([X, X * 0, Z], -1)))
    lid = np.concatenate([lid_thrown / LIGHT_MAX, np.repeat(lid_sky, 3, 2)], 1)
    full = np.zeros((2 * ah + lh, max(aw, 2 * lw), 3), np.float32)
    full[:ah, :aw], full[ah:2 * ah, :aw], full[2 * ah:, :2 * lw] = thrown / LIGHT_MAX, sky, lid
    out = RELIEFS / f'{name}-light.avif'
    Image.fromarray((np.sqrt(np.clip(full, 0, 1)) * 255 + .5).astype(np.uint8)).save(out, quality=70, subsampling='4:4:4', speed=4)
    print(f'{name}: {full.shape[1]}x{full.shape[0]}, atlas {aw}x{ah}, lid {lw}x{lh}, {out.stat().st_size // 1024} KB; thrown light p50 {np.percentile(thrown[thrown > 0], 50):.3f} p95 {np.percentile(thrown[thrown > 0], 95):.3f} p99.5 {np.percentile(thrown[thrown > 0], 99.5):.3f}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], *(int(v) for v in sys.argv[3:4]))
