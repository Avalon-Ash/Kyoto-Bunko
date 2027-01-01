"""Bakes what the pieces on a lid do to the light into the lid's light picture (docs/adr/0064): python scripts/bake-light.py <ward>[-<season>] <source folder> [samples]

What gold, silver and lacquer hide from each other and throw on each other is path traced with Mitsuba 3 (pip install mitsuba; NVIDIA GPU) over the
relief's own heights. The camera is fixed, so what a point sends back is worked out towards it, metal included. What is kept is a share: what comes back
over what would with nothing else there. No hour's light and no colour of it is in it; the page multiplies its own by it. The pieces are under a light that
is the same from all sides, the lid under the room's (room_light): bake-box-room.py goes first.
The two lamps that never move, the high shoji and the candle (scripts/bake-room.py key_window, flame_mesh), are so large and so near that their shadows on
the lid and the walls are traced as well, for a share of the light of each.
View, box and the places of the pieces are read from the site (scripts/relief-places.mjs); what the lid, the walls and the pieces are made of is painted
by the site's own shaders (scripts/plate-ground.mjs: needs the dev server and Chrome).
Writes reliefs/<ward>-light.avif, planes one under another, each value stored as its square root:
  the atlas's first plane at half size: the share, for each colour (R, G, B);
  the same layout: the height, sharp, for the shadows within a piece (G, not a square root: RELIEF_SHADE in three-pack.js); 1 on a piece's tile and 0
  between them (B);
  the lid at BAKED_LIGHT.lidTexel texels a unit: what other things throw on it in the left half; in the right the room it still sees (R), and what it
  has of the high shoji (G) and of the candle (B);
  the box's two near walls (BAKED_LIGHT.box): the light other things throw on them, as a share of what falls on the open lid, then
  under it the share of the sky (R) and of the high shoji (G) each point sees;
  in a ward that raises all it has as one scene (docs/adr/0071), the lid once more, as it is with the scene up.
A season that only takes pieces off a ward's own atlas has its light under its own name (season.js, light).
"""
import functools, importlib.util, json, subprocess, sys
from pathlib import Path

import drjit as dr
import mitsuba as mi
import numpy as np
from PIL import Image

mi.set_variant('cuda_ad_rgb')
ROOT = Path(__file__).resolve().parent.parent
RELIEFS = ROOT / 'src/studies/toji/plate/reliefs'
ROOM_SEEN = ROOT / '.shots/shoin/box'  # where bake-box-room.py leaves the panoramas it traced
DEPTH = 10             # bounces followed
OFF = .15              # plate units a ray starts off its surface
SHARP = .7             # texels of smoothing left on the height (the live mesh has MESH_SIGMA)
RIM = 3                # texels in from an outline over which the picture's height falls to the ground: held up, or the edge hangs in icicles
LACQUER = (.020, .013, .010)  # black lacquer where the site shows none to read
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
    """The atlas's height at half size and as sharp as the picture has it, and where a tile is: G and B of its plane."""
    out = np.zeros((ah, aw, 2), np.float32)
    for piece, t in tiles.items():
        if t.get('powder'):  # lies flush
            continue
        u, v, du, dv = t['tile']
        x0, y0, nx, ny = round(u * aw), round(v * 3 * ah), round(du * aw), round(dv * 3 * ah)
        high = B['piece'](Path(folder), piece, specs[piece], sheets)['planes'][2][..., 0].astype(np.float32)
        out[y0:y0 + ny, x0:x0 + nx] = np.dstack([np.asarray(Image.fromarray(high).resize((nx, ny), Image.BOX)).clip(0, 1), np.ones((ny, nx), np.float32)])
    return out


def spread_out(a, there, steps=24):
    """a, with what lies outside filled from its edge, so that a ray that lands a texel off still finds a material."""
    a, there = a * there[..., None], there.astype(np.float32)
    for _ in range(steps):
        near = lambda x: sum(np.roll(x, (i, j), (0, 1)) for i in (-1, 0, 1) for j in (-1, 0, 1))
        n = near(there); grown = near(a) / np.maximum(n, 1)[..., None]
        a, there = np.where(there[..., None] > 0, a, grown), np.where(there > 0, there, n > 0).astype(np.float32)
    return a


def write_ply(path, V, F, uv=None):
    V = V if uv is None else np.concatenate([V, uv], 1)
    names = ('x', 'y', 'z', 'u', 'v')[:V.shape[1]]
    head = f'ply\nformat binary_little_endian 1.0\nelement vertex {len(V)}\n' + ''.join(f'property float {n}\n' for n in names) + f'element face {len(F)}\nproperty list uchar int vertex_indices\nend_header\n'
    rows = np.zeros(len(F), dtype=[('n', 'u1'), ('i', '<i4', 3)])
    rows['n'], rows['i'] = 3, F
    path.write_bytes(head.encode() + V.astype('<f4').tobytes() + rows.tobytes())


@functools.cache
def the_room():
    """bake-room.py as a module."""
    spec = importlib.util.spec_from_file_location('bake_room', ROOT / 'scripts/bake-room.py')
    room = importlib.util.module_from_spec(spec); spec.loader.exec_module(room)
    return room


def lamps(n=4096):
    """The high shoji and the flame as points, as many as the light each part of them gives: x, y, z and which way each faces (0: all ways)."""
    room = the_room()
    R, (x, y, z), mm = np.random.default_rng(5), room.key_window(), lambda v: float(room.mm(v))
    paper = np.stack([np.full(n, x), y + (R.random(n) - .5) * mm(room.KEY_HIGH), z + (R.random(n) - .5) * mm(room.KEY_WIDE) * room.KEY_LEAVES], -1)
    V, F, v = room.flame_mesh()
    glow = room.flame()[3] @ room.LUMA
    give = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=-1) * np.interp(v[F].mean(1), np.linspace(0, 1, len(glow)), glow)
    flame = V[F].mean(1)[R.choice(len(F), n, p=give / give.sum())]
    return {'shoji': (paper, np.tile([1., 0, 0], (n, 1))), 'candle': (flame, np.zeros((n, 3)))}


def room_light():
    """The room seen from the box, as bake-box-room.py traced it, on an average of the day's and the moon's hours, each made to light the lid alike: 1 is an even light's.
    With it, how much of each direction is the high shoji. Grey: the hours differ in colour, and a share has none."""
    names = [f'autumn.{sky}.{slot}' for sky, slots in (('day', the_room().SLOTS['day']), ('moon', the_room().SLOTS['night'])) for slot in slots]
    missing = [n for n in names if not (ROOM_SEEN / f'{n}.npy').exists()]
    if missing:
        sys.exit(f'run bake-box-room.py first: {ROOM_SEEN} has no {missing[0]}.npy')
    hours = [np.load(ROOM_SEEN / f'{n}.npy')[..., :3] @ the_room().LUMA for n in names]
    h, w = hours[0].shape
    edge = np.sin((.5 - np.arange(h + 1) / h) * np.pi)
    falls = (np.clip(np.sin((.5 - (np.arange(h) + .5) / h) * np.pi), 0, None) * (edge[:-1] - edge[1:]) * 2 / w)[:, None]
    return np.mean([a / (a * falls).sum() for a in hours], 0), np.load(ROOM_SEEN / 'masks.npz')['vis_key']


def walls(b, sides):
    """Every texel of the box's right wall and front wall, on the surface (box.js band: uv runs along the right wall, round the corner, along the front),
    and whether it is the right one. sides: the lid's skirt and the body."""
    n, rows = round((b['run'][1] - b['run'][0]) * b['texel']), round((b['top'] - b['foot']) * b['texel'])
    run, y = np.meshgrid(b['run'][0] + (np.arange(n) + .5) / b['texel'], b['top'] - (np.arange(rows) + .5) / b['texel'])
    hx, hz = (np.where(y > sides[0]['foot'], *(s[k] for s in sides)) for k in ('halfW', 'halfH'))
    along, right = run - 2 * hx, run < 2 * hx + 2 * hz
    return np.stack([np.where(right, hx, np.clip(hx + 2 * hz - along, -hx, hx)), y, np.where(right, np.clip(along - hz, -hz, hz), hz)], -1), right


def up_from_foot(P, stands):
    """The points of a piece turned up about its foot line, as the page raises it (three-pack.js kyotoTreeTransform)."""
    if not stands:
        return P
    foot = np.interp(P[..., 0], *np.transpose(stands['feet']))  # vocab.js footAt
    s, c, up = np.sin(stands['turn']), np.cos(stands['turn']), foot - P[..., 2]
    return np.stack([P[..., 0], up * s + P[..., 1] * c, foot - up * c + P[..., 1] * s], -1)


def main(name, folder, spp=256):
    ward, _, season = name.partition('-')
    site = json.loads(subprocess.run(['node', str(ROOT / 'scripts/relief-places.mjs'), f'W_{ward.upper()}', *([season] if season else [])], capture_output=True, text=True, check=True).stdout)
    LID_TEXEL = site['light']['lidTexel']
    B, sheets, tmp = baker(), {}, ROOT / '.shots/bake' / name
    tmp.mkdir(parents=True, exist_ok=True)
    read = lambda n: json.loads((RELIEFS / f'{n}.json').read_text('utf8'))
    specs = read(ward)
    atlas = site['atlas'].removesuffix('.avif')  # a season may be drawn from another one's pictures
    for piece, changes in (read(atlas) if atlas != ward else {}).items():
        specs[piece] = changes and {k: v for k, v in {**specs[piece], **changes}.items() if v is not None}
    tiles = json.loads('{' + (RELIEFS / f'{atlas}.js').read_text('utf8').split('{', 1)[1].rsplit('}', 1)[0].rstrip().rstrip(',') + '}')
    W, H3 = Image.open(RELIEFS / f'{atlas}.avif').size
    aw, ah = W // 2, H3 // 6  # half size
    view = np.array(site['view'], float) / np.linalg.norm(site['view'])
    meshes, raised, points, poses = {}, {}, [], ('', 'up-') if any(p['stands'] for p in site['parts']) else ('',)
    sharp = heights(tiles, specs, folder, B, sheets, aw, ah)
    # The lid as the site paints it, and the powder of the mountains and the mist sprinkled over it.
    half = [float(v) for v in site['half']]
    subprocess.run(['node', str(ROOT / 'scripts/plate-ground.mjs'), str(tmp), f'W_{ward.upper()}', season or 'autumn', str(GROUND_TEXEL)], check=True)
    shown = lambda n: np.asarray(Image.open(tmp / f'{n}.png').convert('RGBA'), np.float32) / 255
    ground, sides = (shown(n)[..., :3] ** 2 for n in ('lid', 'walls'))
    piece_color, piece_finish = shown('piece'), shown('finish')
    assert piece_color.shape[:2] == (ah, aw), 'the site lays the pieces out as another atlas'
    for piece, t in tiles.items():
        u, v, du, dv = t['tile']
        part = next((p for p in site['parts'] if p['tile'][0] == u and v - 1e-6 <= p['tile'][1] < v + dv), None)
        if part is None or part['flits'] or part['drifts']:  # a bird is now on one tree, now on another; a boat goes down the river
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
        _, p1, p2 = B['piece'](Path(folder), piece, specs[piece], sheets)['planes']
        cover, high = np.dstack([p1, p2[..., 1:]]), p2[..., 0]
        solid = cover.sum(-1) > .5
        core = B['spread'](solid.astype(np.float32), RIM, np.minimum) > .5
        high = np.where(solid & ~core, np.maximum(high, B['spread'](high * core, RIM + 1, np.maximum) * .8), high)
        th, tw = high.shape
        X, Z = np.meshgrid(x + (np.arange(tw) + .5) / tw * w, top + (np.arange(th) + .5) / th * height)
        own = np.stack([X, high * part['rise'] + lift, Z], -1)
        # What lies over another of its scene lies as far in front of it as the page draws it, or the two would go through each other. Standing, each is on its own line.
        P = own + part.get('over', 0) * view
        idx = np.arange(th * tw).reshape(th, tw)
        quad = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1)
        ok = solid[:-1, :-1] & solid[1:, :-1] & solid[1:, 1:] & solid[:-1, 1:]
        uv = np.stack(np.meshgrid(u + (np.arange(tw) + .5) / tw * du, 3 * (v + (np.arange(th) + .5) / th * dv)), -1)
        glossy = (cover.argmax(-1) == 2) & ('rock' not in str(specs[piece]['mats'].get('dark')))  # under clear lacquer
        for k, there in (('lacquer', glossy), ('plain', ~glossy)):
            q = quad[ok & there[:-1, :-1]]
            if len(q):
                used, inv = np.unique(np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), return_inverse=True)
                for into, at in ((meshes, P), (raised, up_from_foot(own, part['stands']))):
                    into.setdefault(k, []).append((at.reshape(-1, 3)[used], inv.reshape(-1, 3), uv.reshape(-1, 2)[used]))
        # Every half-size texel of the tile, and where it lies.
        x0, y0, nx, ny = round(u * aw), round(v * 3 * ah), round(du * aw), round(dv * 3 * ah)
        iy, ix = np.minimum(((np.arange(ny) + .5) / ny * th).astype(int), th - 1), np.minimum(((np.arange(nx) + .5) / nx * tw).astype(int), tw - 1)
        points.append((x0, y0, P[iy][:, ix], solid[iy][:, ix]))

    two = lambda b: {'type': 'twosided', 'b': b}
    rgb = lambda c: {'type': 'rgb', 'value': [float(v) for v in c]}
    metal = lambda c, a: {'type': 'roughconductor', 'material': 'none', 'specular_reflectance': rgb(c), 'alpha': a}
    coat = lambda c, a: {'type': 'roughplastic', 'diffuse_reflectance': rgb(c), 'int_ior': 1.5, 'alpha': a}
    raw = lambda a: {'type': 'bitmap', 'bitmap': mi.Bitmap(np.ascontiguousarray(a, np.float32)), 'raw': True, 'wrap_mode': 'clamp'}
    # Three's physical material is Mitsuba's principled one. Texels no piece owns take what lies next to them.
    there = piece_color[..., 3] > .5
    color, finish = (spread_out(a[..., :3], there) for a in (piece_color ** 2, piece_finish))
    black = there & (piece_finish[..., 2] > 0)
    under, gloss = (np.median(color[black], 0), float(np.median(finish[black][:, 2]))) if black.any() else (LACQUER, .05)
    looks = {'lacquer': two(coat(under, gloss ** 2)),
             'plain': two({'type': 'principled', 'base_color': raw(color.clip(0, .99)), 'metallic': raw(finish[..., :1]), 'roughness': raw(finish[..., 1:2].clip(.05, 1)), 'specular': .5})}
    nashiji = lambda c: two({'type': 'principled', 'base_color': c, 'metallic': .5, 'roughness': .5, 'clearcoat': .6, 'clearcoat_gloss': .9})
    picture_of = lambda a: {'type': 'bitmap', 'bitmap': mi.Bitmap(np.clip(a, 0, .98)), 'raw': True, 'wrap_mode': 'clamp'}
    lid, side = nashiji(picture_of(ground[::-1])), nashiji(picture_of(sides[::-1]))
    clay = two({'type': 'diffuse', 'reflectance': rgb((1., 1., 1.))})
    for k, l in [(pose + k, l) for pose in poses for k, l in (raised if pose else meshes).items()]:
        n, Fs = 0, []
        for V, F, _ in l:
            Fs.append(F + n); n += len(V)
        write_ply(tmp / f'{k}.ply', np.concatenate([V for V, _, _ in l]), np.concatenate(Fs), np.concatenate([uv for _, _, uv in l]))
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

    # Mitsuba's own panorama starts a quarter turn from bake-box-room.py's.
    sky_of = lambda a: {'type': 'envmap', 'bitmap': mi.Bitmap(np.repeat(np.roll(a, -a.shape[1] // 4, 1)[..., None], 3, 2).astype(np.float32))}

    def scene(white, sky=None, pose=''):
        """The box under a light that is 1 from all sides, or under sky; white: everything on it a perfect white; pose 'up-': its scene standing."""
        lamp = {'env': sky or {'type': 'constant', 'radiance': 1.}}
        return mi.load_dict({'type': 'scene', **lamp, 'lid': {'type': 'rectangle', 'to_world': mi.ScalarTransform4f().rotate([1, 0, 0], -90).scale([*half, 1]), 'b': clay if white else lid},
                             'shelf': {'type': 'rectangle', 'to_world': mi.ScalarTransform4f().translate([0, foot, 0]).rotate([1, 0, 0], -90).scale([VIEW_FAR * 4, VIEW_FAR * 4, 1]), 'b': two({'type': 'diffuse', 'reflectance': rgb(site['shelf'])})},
                             **{f'box-{k}': {'type': 'ply', 'filename': str(tmp / f'box-{k}.ply'), 'face_normals': True, 'b': clay if white else side if s['nashiji'] else two(metal(linear(s['color']), s['roughness'] ** 2))} for k, s in shell.items()},
                             **{k: {'type': 'ply', 'filename': str(tmp / f'{pose}{k}.ply'), 'b': clay if white else looks[k]} for k in meshes}})

    real = scene(False)
    white = scene(True)

    def rays(P, off, shoot, take, outs):
        """The means, over spp rays from each of the points P held off by off, of the colours take(ray, sampler) gives; shoot(sampler, i) says which way each goes."""
        n, per, passes = len(P), 32, max(1, spp // 32)
        total = np.zeros((outs, n, 3))
        for k in range(passes):
            sampler = mi.load_dict({'type': 'independent'}); sampler.seed(1 + k, n * per)
            i = dr.arange(mi.UInt32, n * per) // per
            o = dr.gather(mi.Point3f, mi.Point3f(*(P + off * OFF).T.astype(np.float32)), i)
            for j, got in enumerate(take(mi.Ray3f(o, shoot(sampler, i)), sampler)):
                out = dr.zeros(mi.Color3f, n); dr.scatter_add(out, got, i)
                total[j] += np.array(out).reshape(3, -1).T / per / passes
        return total

    down = lambda sampler, i: mi.Vector3f(*[float(-v) for v in view])
    path = lambda **kw: mi.load_dict({'type': 'path', 'rr_depth': 32, **kw})

    def seen(sc, P):
        """What each point sends towards the camera of the light that reaches it straight."""
        once = path(max_depth=2)
        return rays(P, view, down, lambda ray, sampler: [once.sample(sc, sampler, ray)[0]], 1)[0]

    def shares(P, sc=real, sky=None):
        """Of the light of the scene sc, what each point sends towards the camera over what it would with nothing else there: what comes straight, and by way of other things.
        sky: the part of that light which counts as coming straight (all of it)."""
        onward = path(max_depth=DEPTH - 1)
        whole = sc.environment()

        def of(light, way):
            s = dr.zeros(mi.SurfaceInteraction3f, dr.width(way)); s.wi = -way
            return light.eval(s)

        def take(ray, sampler):
            si = sc.ray_intersect(ray)
            way, weight = si.bsdf().sample(mi.BSDFContext(), si, sampler.next_1d(), sampler.next_2d(), si.is_valid())
            weight = dr.select(dr.isfinite(weight), weight, 0.)
            on = si.spawn_ray(si.to_world(way.wo)); hit = sc.ray_test(on)
            counted = weight * of(sky or whole, on.d)
            return [weight * of(whole, on.d), counted, dr.select(hit, 0., counted), dr.select(hit, weight * onward.sample(sc, sampler, on)[0], 0.)]
        alone, counted, straight, thrown = rays(P, view, down, take, 4)
        return straight / np.maximum(counted, 1e-4), thrown / np.maximum(alone, 1e-4)

    def arriving(P, N):
        """What other surfaces send to each point, whose surface faces N, as the radiance of a white wall there."""
        facing, all_ways = mi.Normal3f(*N.T.astype(np.float32)), path(max_depth=DEPTH, hide_emitters=True)
        return rays(P, N, lambda sampler, i: mi.Frame3f(dr.gather(mi.Normal3f, facing, i)).to_world(mi.warp.square_to_cosine_hemisphere(sampler.next_2d())),
                    lambda ray, sampler: [all_ways.sample(real, sampler, ray)[0]], 1)[0]

    def reached(P, N, lamp, sc=real):
        """What each point, whose surface faces N, has of a lamp, over what it would with nothing in between."""
        n, per, passes = len(P), 32, max(1, spp // 32)
        got, whole = np.zeros(n), np.zeros(n)
        o0 = P + N * OFF
        for k in range(passes):
            pick = np.random.default_rng(k).integers(len(lamp[0]), size=(n, per))
            to = lamp[0][pick] - o0[:, None]; far = np.linalg.norm(to, axis=-1); way = to / far[..., None]
            turned = np.where(np.any(lamp[1][pick] != 0, -1), np.abs((way * lamp[1][pick]).sum(-1)), 1.)
            falls = np.clip((way * N[:, None]).sum(-1), 0, None) * turned / far ** 2
            ray = mi.Ray3f(mi.Point3f(*np.repeat(o0, per, 0).T.astype(np.float32)), mi.Vector3f(*way.reshape(-1, 3).T.astype(np.float32)), maxt=mi.Float(far.ravel().astype(np.float32) * .999), time=0., wavelengths=[])
            free = ~np.array(sc.ray_test(ray)).reshape(n, per)
            got += (falls * free).sum(1); whole += falls.sum(1)
        return np.where(whole > 1e-12, got / np.maximum(whole, 1e-12), 1).astype(np.float32)

    def baked(P, *light):
        return [a.clip(0, None).reshape(*P.shape[:2], 3).astype(np.float32) for a in shares(P.reshape(-1, 3), *light)]

    def calm(a):
        """Takes the sampling noise out."""
        h, w = a.shape[:2]
        if min(h, w) < 32:
            return a
        return np.array(mi.OptixDenoiser(input_size=[w, h])(mi.TensorXf(np.repeat(a, 3, 2) if a.shape[2] == 1 else a)))[..., :a.shape[2]]

    share = np.ones((ah, aw, 3), np.float32)
    for x0, y0, P, solid in points:
        ny, nx = P.shape[:2]
        share[y0:y0 + ny, x0:x0 + nx] = np.where(solid[..., None], calm(sum(baked(P))), 1)
    lw, lh = round(2 * half[0] * LID_TEXEL), round(2 * half[1] * LID_TEXEL)
    X, Z = np.meshgrid((np.arange(lw) + .5) / LID_TEXEL - half[0], (np.arange(lh) + .5) / LID_TEXEL - half[1])
    lit_by, level = lamps(), np.stack([X, X * 0, Z], -1)
    # What falls on the lid comes from the window's side, which the pieces stand in the way of: an even light would leave their shadows far too light.
    seen_room, is_shoji = room_light()
    def lid_under(pose):
        lit = scene(False, sky_of(seen_room), pose)
        lid_open, lid_thrown = (calm(a) for a in baked(level, lit, mi.load_dict(sky_of(seen_room * (1 - is_shoji)))))
        lid_lamps = [calm(reached(level.reshape(-1, 3), np.array([[0., 1, 0]]), lamp, lit).reshape(lh, lw, 1)) for lamp in lit_by.values()]
        return np.concatenate([lid_thrown, np.dstack([lid_open.mean(-1), *lid_lamps])], 1)
    lids = [lid_under(pose) for pose in poses]
    # The walls: what falls on them from other things, as a share of what falls on the open lid; and what each point has of the sky and of the high shoji.
    P, right = walls(site['light']['box'], site['walls'])
    flat, facing = P.reshape(-1, 3), np.where(right.reshape(-1, 1), [1., 0, 0], [0, 0, 1.])
    plane = lambda a: calm(np.clip(a, 0, None).reshape(*P.shape[:2], -1).astype(np.float32))
    open_sky, open_shoji = plane(seen(white, flat)[:, :1])[..., 0], plane(reached(flat, facing, lit_by['shoji']))[..., 0]
    wall = np.concatenate([plane(arriving(flat, facing)), np.dstack([open_sky, open_shoji, open_sky * 0])])
    height = np.dstack([sharp[..., :1] * 0, sharp ** 2])  # squared, for the root taken below
    full = np.zeros((2 * ah + lh * len(lids) + len(wall), max(aw, 2 * lw, wall.shape[1]), 3), np.float32)
    full[:ah, :aw], full[ah:2 * ah, :aw], full[2 * ah:2 * ah + lh, :2 * lw], full[2 * ah + lh:2 * ah + lh + len(wall), :wall.shape[1]] = share, height, lids[0], wall
    if len(lids) > 1:
        full[2 * ah + lh + len(wall):, :2 * lw] = lids[1]
    out = RELIEFS / f'{name}-light.avif'
    Image.fromarray((np.sqrt(np.clip(full, 0, 1)) * 255 + .5).astype(np.uint8)).save(out, quality=70, subsampling='4:4:4', speed=4)
    print(f'{name}: {full.shape[1]}x{full.shape[0]}, atlas {aw}x{ah}, lid {lw}x{lh}, {out.stat().st_size // 1024} KB; share p5 {np.percentile(share[share < 1], 5):.3f} p50 {np.percentile(share[share < 1], 50):.3f}, over 1: {(share > 1.02).mean():.2%}; thrown on the lid p99 {np.percentile(lids[0][:, :lw], 99):.3f}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], *(int(v) for v in sys.argv[3:4]))
