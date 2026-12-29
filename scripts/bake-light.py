"""Bakes the light that does not move into a ward's relief atlas (docs/plans/2026-12-23-light-first.md): python scripts/bake-light.py <ward>[-<season>] <source folder> [samples] [view.npy]

The room's window, its sky and what gold, silver and lacquer throw on each other are path traced with Mitsuba 3 (pip install mitsuba;
NVIDIA GPU) over the relief's own heights. The camera is fixed, so what a point sends back is worked out towards it, metal included.
Room, view, box and the places of the pieces are read from the site (scripts/relief-places.mjs); so is the lid's nashiji, painted by the
site's own shader (scripts/plate-ground.mjs: needs the dev server and Chrome). The visitor's lamp stays live.
With a view named, nothing is baked: the same scene is path traced as the camera sees it (linear light, no tone curve), to hold beside the live one.
Writes reliefs/<ward>-light.avif, planes one under another, each value stored as its square root:
  the atlas's first plane at half size: light thrown by other surfaces (R, G, B), over BAKED_LIGHT.max (room-env.js);
  the same layout: the share of the sky each point sees (R); the height, sharp, for the shadows within a piece (G, not a square root:
  RELIEF_SHADE in three-pack.js); 1 on a piece's tile and 0 between them (B);
  the lid at BAKED_LIGHT.lidTexel texels a unit: thrown light in its left half, the sky it sees in its right;
  the box's two near walls (BAKED_LIGHT.box): the light other things throw on them, as a share of what falls on the open lid, then
  under it the share of the sky (R) and of the window (G) each point sees.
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
GROUND_TEXEL = 3       # texels a plate unit of the lid's picture: the smallest chip is two units
VIEW_FAR = 1500.


def linear(hexed):
    c = np.array([int(hexed[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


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


def heights(tiles, specs, folder, B, sheets, aw, ah):
    """The atlas's height at half size and as sharp as the picture has it, and where a tile is: G and B of the sky's plane."""
    out = np.zeros((ah, aw, 2), np.float32)
    for piece, t in tiles.items():
        if t.get('powder'):  # lies flush
            continue
        u, v, du, dv = t['tile']
        x0, y0, nx, ny = round(u * aw), round(v * 3 * ah), round(du * aw), round(dv * 3 * ah)
        high = B['piece'](Path(folder), piece, specs[piece], sheets)['planes'][2][..., 0].astype(np.float32)
        out[y0:y0 + ny, x0:x0 + nx] = np.dstack([np.asarray(Image.fromarray(high).resize((nx, ny), Image.BOX)).clip(0, 1), np.ones((ny, nx), np.float32)])
    return out


def write_ply(path, V, F, uv=None):
    V = V if uv is None else np.concatenate([V, uv], 1)
    names = ('x', 'y', 'z', 'u', 'v')[:V.shape[1]]
    head = f'ply\nformat binary_little_endian 1.0\nelement vertex {len(V)}\n' + ''.join(f'property float {n}\n' for n in names) + f'element face {len(F)}\nproperty list uchar int vertex_indices\nend_header\n'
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
    return mi.Bitmap((img + r['direct']['ambient']['day']['intensity'] / np.pi).astype(np.float32)), key, win


def walls(b, sides):
    """Every texel of the box's right wall and front wall, on the surface (box.js band: uv runs along the right wall, round the corner, along the front),
    and whether it is the right one. sides: the lid's skirt and the body."""
    n, rows = round((b['run'][1] - b['run'][0]) * b['texel']), round((b['top'] - b['foot']) * b['texel'])
    run, y = np.meshgrid(b['run'][0] + (np.arange(n) + .5) / b['texel'], b['top'] - (np.arange(rows) + .5) / b['texel'])
    hx, hz = (np.where(y > sides[0]['foot'], *(s[k] for s in sides)) for k in ('halfW', 'halfH'))
    along, right = run - 2 * hx, run < 2 * hx + 2 * hz
    return np.stack([np.where(right, hx, np.clip(hx + 2 * hz - along, -hx, hx)), y, np.where(right, np.clip(along - hz, -hz, hz), hz)], -1), right


def main(name, folder, spp=256, view_file=None):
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
    sharp = heights(tiles, specs, folder, B, sheets, aw, ah)
    # The lid as the site paints it, and the powder of the mountains and the mist sprinkled over it.
    half = [float(v) for v in site['half']]
    subprocess.run(['node', str(ROOT / 'scripts/plate-ground.mjs'), str(tmp), f'W_{ward.upper()}', season or 'autumn', str(GROUND_TEXEL)], check=True)
    ground, sides = ((np.asarray(Image.open(tmp / f'{n}.png').convert('RGB'), np.float32) / 255) ** 2 for n in ('lid', 'walls'))
    for piece, t in tiles.items():
        u, v, du, dv = t['tile']
        part = next((p for p in site['parts'] if p['tile'][0] == u and v - 1e-6 <= p['tile'][1] < v + dv), None)
        if part is None or part['flits']:  # a bird is now on one tree, now on another
            continue
        # The whole piece's place, from any one of its storeys.
        x, z, w, h = part['rect']
        scale = h / part['tile'][3]
        top, height = z - (part['tile'][1] - v) * scale, dv * scale
        if t.get('powder'):  # lies flush: it changes the lid's colour, not its form
            cover = B['piece'](Path(folder), piece, specs[piece], sheets)['planes'][1][..., 0]
            gx, gz = np.meshgrid((np.arange(ground.shape[1]) + .5) / GROUND_TEXEL - half[0], (np.arange(ground.shape[0]) + .5) / GROUND_TEXEL - half[1])
            i, j = np.floor((gz - top) / height * cover.shape[0]).astype(int), np.floor((gx - x) / w * cover.shape[1]).astype(int)
            on = (i >= 0) & (j >= 0) & (i < cover.shape[0]) & (j < cover.shape[1])
            thick = np.where(on, cover[np.where(on, i, 0), np.where(on, j, 0)], 0)[..., None]
            ground = (ground * (1 - thick) + linear(part['color']) * thick).astype(np.float32)
            continue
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
    nashiji = lambda c: two({'type': 'principled', 'base_color': c, 'metallic': .5, 'roughness': .5, 'clearcoat': .6, 'clearcoat_gloss': .9})
    picture_of = lambda a: {'type': 'bitmap', 'bitmap': mi.Bitmap(np.clip(a, 0, .98)), 'raw': True, 'wrap_mode': 'clamp'}
    lid, side = nashiji(picture_of(ground[::-1])), nashiji(picture_of(sides[::-1]))
    clay = two({'type': 'diffuse', 'reflectance': rgb((1., 1., 1.))})
    light, key, window = room(site)
    for k, l in meshes.items():
        n, Vs, Fs = 0, [], []
        for V, F in l:
            Vs.append(V); Fs.append(F + n); n += len(V)
        write_ply(tmp / f'{k}.ply', np.concatenate(Vs), np.concatenate(Fs))
    # The closed box under the lid, the gold lip round the picture, and what it all stands on.
    (hw, hh), (rw, rh) = half, site['rim']
    lip = np.array([[a, 0, b] for x0, z0, x1, z1 in ((-rw, -rh, rw, -hh), (-rw, hh, rw, rh), (-rw, -hh, -hw, hh), (hw, -hh, rw, hh)) for a, b in ((x0, z0), (x0, z1), (x1, z1), (x0, z0), (x1, z1), (x1, z0))])
    shell = {s['name']: s for s in site['shell']}
    for k, s in shell.items():
        V, uv = np.array(s['at']).reshape(-1, 3), np.array(s['uv']).reshape(-1, 2)
        if k == 'edge':
            V, uv = np.concatenate([V, lip]), np.concatenate([uv, lip[:, :2]])
        b = site['light']['box']
        write_ply(tmp / f'box-{k}.ply', V, np.arange(len(V)).reshape(-1, 3), (uv - [b['run'][0], b['foot']]) / [b['run'][1] - b['run'][0], b['top'] - b['foot']])
    foot = min(min(s['at'][1::3]) for s in site['shell'])

    lamps = {'env': {'type': 'envmap', 'bitmap': light},
             'key': {'type': 'directional', 'direction': [float(-v) for v in key], 'irradiance': rgb(np.array(site['room']['key']['day']) * site['room']['direct']['key']['day']['intensity'])}}

    def scene(white, only=None):
        """The box in its room; or (white) everything a perfect white under an even sky, or under the light in only."""
        lamp = {'env': {'type': 'envmap', 'bitmap': only} if only else {'type': 'constant', 'radiance': 1.}} if white else lamps
        return mi.load_dict({'type': 'scene', **lamp, 'lid': {'type': 'rectangle', 'to_world': mi.ScalarTransform4f().rotate([1, 0, 0], -90).scale([*half, 1]), 'b': clay if white else lid},
                             'shelf': {'type': 'rectangle', 'to_world': mi.ScalarTransform4f().translate([0, foot, 0]).rotate([1, 0, 0], -90).scale([VIEW_FAR * 4, VIEW_FAR * 4, 1]), 'b': two({'type': 'diffuse', 'reflectance': rgb(site['room']['shelf'])})},
                             **{f'box-{k}': {'type': 'ply', 'filename': str(tmp / f'box-{k}.ply'), 'face_normals': True, 'b': clay if white else side if s['nashiji'] else two(metal(linear(s['color']), s['roughness'] ** 2))} for k, s in shell.items()},
                             **{k: {'type': 'ply', 'filename': str(tmp / f'{k}.ply'), 'b': clay if white else looks[k]} for k in meshes}})

    view = np.array(site['view'], float) / np.linalg.norm(site['view'])
    real = scene(False)
    if view_file:
        w, h, wide = 1440, 900, 560.
        film = {'type': 'hdrfilm', 'width': w, 'height': h, 'rfilter': {'type': 'gaussian'}}
        eye = mi.ScalarTransform4f().look_at(origin=[float(v) for v in view * VIEW_FAR], target=[0, 0, 0], up=[0, 1, 0]).scale([wide, wide, 1])
        shot = mi.render(real, sensor=mi.load_dict({'type': 'orthographic', 'to_world': eye, 'film': film}), integrator=mi.load_dict({'type': 'path', 'max_depth': DEPTH}), spp=spp)
        np.save(view_file, np.array(mi.OptixDenoiser(input_size=[w, h])(shot[..., :3])))
        return
    white = scene(True)

    def traced(sc, P, off, shoot, seed=1, **path):
        """The mean of what comes back along rays from the points P, held off by off; shoot(sampler, i) says which way each goes."""
        n, per, total = len(P), 32, 0.
        integrator = mi.load_dict({'type': 'path', 'rr_depth': 32, **path})
        for k in range(max(1, spp // per)):
            sampler = mi.load_dict({'type': 'independent'})
            sampler.seed(seed + k, n * per)
            i = dr.arange(mi.UInt32, n * per) // per
            o = dr.gather(mi.Point3f, mi.Point3f(*(P + off * OFF).T.astype(np.float32)), i)
            out = dr.zeros(mi.Color3f, n)
            dr.scatter_add(out, integrator.sample(sc, sampler, mi.Ray3f(o, shoot(sampler, i)))[0], i)
            total = total + np.array(out).reshape(3, -1).T / per
        return total / max(1, spp // per)

    def seen(sc, P, depth):
        """What each point sends towards the camera."""
        return traced(sc, P, view, lambda sampler, i: mi.Vector3f(*[float(-v) for v in view]), max_depth=depth)

    def arriving(P, N):
        """What other surfaces send to each point, whose surface faces N, as the radiance of a white wall there."""
        facing = mi.Normal3f(*N.T.astype(np.float32))
        return traced(real, P, N, lambda sampler, i: mi.Frame3f(dr.gather(mi.Normal3f, facing, i)).to_world(mi.warp.square_to_cosine_hemisphere(sampler.next_2d())), max_depth=DEPTH, hide_emitters=True)

    def baked(P):
        flat = P.reshape(-1, 3)
        thrown = seen(real, flat, DEPTH) - seen(real, flat, 2)
        sky = seen(white, flat, 2)[:, :1]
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
    lid_planes = np.concatenate([lid_thrown / LIGHT_MAX, np.repeat(lid_sky, 3, 2)], 1)
    # The walls: what falls on them from other things, as a share of what falls on the open lid; and how much of the window a point sees, as a
    # share of what a wall facing its way takes from it with nothing in between.
    P, right = walls(site['light']['box'], site['walls'])
    flat, facing = P.reshape(-1, 3), np.where(right.reshape(-1, 1), [1., 0, 0], [0, 0, 1.])
    plane = lambda a: calm(np.clip(a, 0, None).reshape(*P.shape[:2], -1).astype(np.float32))
    bare_lid = mi.load_dict({'type': 'scene', **lamps, 'lid': {'type': 'rectangle', 'to_world': mi.ScalarTransform4f().rotate([1, 0, 0], -90), 'b': clay}})
    lit = plane(seen(scene(True, mi.Bitmap(np.repeat(window, 3, 2).astype(np.float32))), flat, 2)[:, :1])[..., 0]
    whole = np.where(right, lit[right].max(), lit[~right].max())
    open_sky, open_window = plane(seen(white, flat, 2)[:, :1])[..., 0], np.where(whole > .01, lit / np.maximum(whole, .01), 1)  # a wall the window never reaches loses nothing
    wall = np.concatenate([plane(arriving(flat, facing) / seen(bare_lid, np.zeros((64, 3)), 2).mean(0)), np.dstack([open_sky, open_window, open_sky * 0])])
    sky = np.dstack([sky, sharp ** 2])  # squared, for the root taken below
    full = np.zeros((2 * ah + lh + len(wall), max(aw, 2 * lw, wall.shape[1]), 3), np.float32)
    full[:ah, :aw], full[ah:2 * ah, :aw], full[2 * ah:2 * ah + lh, :2 * lw], full[2 * ah + lh:, :wall.shape[1]] = thrown / LIGHT_MAX, sky, lid_planes, wall
    out = RELIEFS / f'{name}-light.avif'
    Image.fromarray((np.sqrt(np.clip(full, 0, 1)) * 255 + .5).astype(np.uint8)).save(out, quality=70, subsampling='4:4:4', speed=4)
    print(f'{name}: {full.shape[1]}x{full.shape[0]}, atlas {aw}x{ah}, lid {lw}x{lh}, {out.stat().st_size // 1024} KB; thrown light p50 {np.percentile(thrown[thrown > 0], 50):.3f} p95 {np.percentile(thrown[thrown > 0], 95):.3f} p99.5 {np.percentile(thrown[thrown > 0], 99.5):.3f}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], *(int(v) for v in sys.argv[3:4]), *sys.argv[4:5])
