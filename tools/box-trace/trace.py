"""Path-traced reference for the lacquer box in the closed shoin room (a ward in autumn), as the page would show it: the room and its light
are scripts/bake-room.py's, and so are the exposure and the tone curve, for the box as for the room (box.json calibration). What the raised pieces are made of comes from the site's own
shader, pixel by pixel through the same camera (live.mjs: albedo, finish), as ADR 0050 has it: what is left to differ is how light travels.
Run:
    python tools/box-trace/trace.py --draft
    python tools/box-trace/trace.py
    python tools/box-trace/trace.py --only kita-day.afternoon-near    # another hour, by its slot's name (room-sky.js); live.mjs and compare.py take "day.afternoon"
    python tools/box-trace/trace.py --only minami.winter-day.morning-near    # another season; live.mjs and compare.py take "minami.winter" for the ward
"""
import argparse, base64, importlib.util, json, subprocess, sys, time
from pathlib import Path

sys.dont_write_bytecode = True
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
spec = importlib.util.spec_from_file_location('bake_room', ROOT / 'scripts/bake-room.py')
BR = importlib.util.module_from_spec(spec); spec.loader.exec_module(BR)
BL, mi, mm = BR.BL, BR.mi, lambda v: float(BR.mm(v))
Image.MAX_IMAGE_PIXELS = None
TMP, LIVE, OUT = HERE / 'tmp', HERE / 'live', HERE / 'out'
BR.TMP = TMP / 'room'
for d in (TMP, OUT, BR.TMP): d.mkdir(parents=True, exist_ok=True)
SOURCES = Path('C:/Git/_asset_staging/kyoto_reliefs')  # 只讀
ONLY = argparse.ArgumentParser(add_help=False); ONLY.add_argument('--only', default='kita-day-near,kita-night-near')  # its names begin with the ward, all with the same one
PLACE = ONLY.parse_known_args()[0].only.partition('-')[0]  # "minami.winter": the ward and the season, autumn where none is named
WARD, SEASON = PLACE.partition('.')[0], PLACE.partition('.')[2] or 'autumn'
GROUND = TMP / f'{WARD}-{SEASON}'  # ground.mjs
SITE = json.loads(subprocess.run(['node', str(HERE / 'places.mjs'), f'W_{WARD.upper()}', SEASON], capture_output=True, text=True, encoding='utf8', check=True, cwd=ROOT).stdout)
ROOM, LID, two, rgb, diffuse, principled, picture = BR.ROOM, SITE['lid'], BR.two, BR.rgb, BR.diffuse, BR.principled, BR.picture
half = np.array([LID['picture']['halfW'], LID['picture']['halfH']])
DEPTH = BR.DEPTH

def shoin(time_of, alone=False):
    """The room and what lights it, as its picture is traced (scripts/bake-room.py lit). alone: by the candle and nothing else."""
    light, _, slot = time_of.partition('.')
    parts, lamps = BR.lit(SEASON, light, alone, slot or None)
    return {**parts, **lamps}


# ---- 盒子：網站的地形、姿勢與每片金的傾斜
def texture(d):
    kind = {1009: np.uint8, 1015: np.float32, 1016: np.float16}[d['type']]
    return np.frombuffer(base64.b64decode(d['data']), kind).reshape(d['h'], d['w'], -1)


class Pose:
    def __init__(self, state):
        self.state, self.soft, self.ident = texture(state['state']), texture(state['soft'])[..., 0].astype(float), texture(state['ident'])
        assert state['opening'] == 0
        print('  tilt off level', np.abs(np.array(state['tilt']) - np.eye(3).ravel()).max(), flush=True)

    def ground(self, x, z):
        x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float))
        cx, cz = np.clip(x, -half[0], half[0]), np.clip(z, -half[1], half[1])
        u, v = (cx + half[0]) / (2 * half[0]), (cz + half[1]) / (2 * half[1])
        h, w = self.ident.shape[:2]
        rise = self.state[0, self.ident[np.clip((v * h).astype(int), 0, h - 1), np.clip((u * w).astype(int), 0, w - 1), 0], 2]
        sh, sw = self.soft.shape
        a, b = np.clip(u * sw - .5, 0, sw - 1.001), np.clip(v * sh - .5, 0, sh - 1.001)
        i, j = a.astype(int), b.astype(int); f, g = a - i, b - j; s = self.soft
        hs = (s[j, i] * (1 - f) + s[j, i + 1] * f) * (1 - g) + (s[j + 1, i] * (1 - f) + s[j + 1, i + 1] * f) * g
        edge = [1 - BL.smooth(k - LID['fade']['from'], k - LID['fade']['to'], np.abs(c)) for k, c in ((half[0], cx), (half[1], cz))]
        dome = LID['dome'] * (1 - (x / LID['rim']['halfW']) ** 2) * (1 - (z / LID['rim']['halfH']) ** 2)
        return dome + hs * LID['swell'] * (.3 + .7 * rise) * edge[0] * edge[1]


metal = lambda c, a: {'type': 'roughconductor', 'material': 'none', 'specular_reflectance': c if isinstance(c, dict) else rgb(c), 'alpha': a}
coat = lambda c, a: {'type': 'roughplastic', 'diffuse_reflectance': rgb(c), 'int_ior': 1.5, 'alpha': a}
GLINT = .3   # 閃光那一瓣佔的份量：照網站兩瓣的係數（.45 × 1.25 × 1.9 對 .53 × 1.2）與瓣寬估
FILM = .075  # 漆膜映出的份額：折射率 1.5、視線離法線 56 度的菲涅耳
ALPHA = {'chip': .33,  # 網站金片本體的瓣寬：指數 16（M_CHIP_LOBE）換算
          'metal': .3, 'sheet': .12, 'glint': .167,  # 網站金片的閃光：指數 70
          'film': .05}


# The one lacquer over every raised piece (three-pack.js COAT.shine .32 at roughness .1). A full coat of Mitsuba's principled material is a quarter of three's.
SHINE = {'clearcoat': 1., 'clearcoat_gloss': .91}


def under_film(b):
    return two({'type': 'blendbsdf', 'weight': FILM, 'a': b, 'b': metal((1., 1., 1.), ALPHA['film'])})


def live_terms(name, state):
    """live.mjs's planes, by name: height, width, rgba, rows from the top."""
    w, h = (round(v) for v in state['rect'][2:])
    planes = np.fromfile(LIVE / f'{name}.f16', np.float16).reshape(len(state['terms']), h, w, 4)[:, ::-1].astype(np.float32)
    return dict(zip(state['terms'], planes))


def site_looks(terms):
    """The pieces' materials as the site's shader has them, laid on along the camera's rays: three's physical material is Mitsuba's principled one."""
    there = terms['albedo'][..., 3] > .5
    raw = lambda a: {'type': 'bitmap', 'bitmap': mi.Bitmap(np.ascontiguousarray(a, np.float32)), 'raw': True, 'wrap_mode': 'clamp'}
    albedo, finish = (BL.spread_out(terms[k][..., :3], there) for k in ('albedo', 'finish'))
    lacquer = there & (terms['finish'][..., 2] > 0)
    under = np.median(terms['albedo'][lacquer][:, :3], 0) if lacquer.any() else BL.LACQUER
    gloss = float(np.median(terms['finish'][lacquer][:, 2])) if lacquer.any() else .0525
    plain = two({'type': 'principled', 'base_color': raw(albedo.clip(0, .99)), 'metallic': raw(finish[..., :1].clip(0, 1)), 'roughness': raw(finish[..., 1:2].clip(.05, 1)), 'specular': .5, **SHINE})
    return lambda kind: two(coat(under, gloss ** 2)) if kind == 'lacquer' else plain


def pieces(pose, ground, rough, slope, flake, looks, frame):
    """Relief meshes posed from the live state; autumn uses the base ward atlas when no season override exists."""
    B, sheets, meshes, matte = BL.baker(), {}, {}, np.zeros(flake.shape)
    read = lambda n: json.loads((BL.RELIEFS / f'{n}.json').read_text('utf8'))
    specs = read(WARD)
    season_path = BL.RELIEFS / f'{WARD}-{SEASON}.json'
    if season_path.exists():
        name = f'{WARD}-{SEASON}'
        for piece, changes in read(name).items():
            specs[piece] = changes and {k: v for k, v in {**specs[piece], **changes}.items() if v is not None}
    else:
        name = WARD
    tiles = json.loads('{' + (BL.RELIEFS / f'{name}.js').read_text('utf8').split('{', 1)[1].rsplit('}', 1)[0].rstrip().rstrip(',') + '}')
    texel = ground.shape[1] / (2 * half[0])
    for piece, t in tiles.items():
        u, v, du, dv = t['tile']
        part = next((p for p in SITE['parts'] if p['tile'][0] == u and v - 1e-6 <= p['tile'][1] < v + dv), None)
        if part is None or part['flits']: continue
        x, z, w, h = part['rect']; scale = h / part['tile'][3]
        top, height = z - (part['tile'][1] - v) * scale, dv * scale
        baked = B['piece'](SOURCES, piece, specs[piece], sheets)['planes']
        if t.get('powder'):
            cover = baked[1][..., 0]
            up = part['layers'][0][2] + (LID['rest']['mist'] if piece.startswith('mist') else LID['rest']['tree'])
            away = BR.VIEW / -BR.VIEW[1] * up; x, top = x + away[0], top + away[2]
            gx, gz = np.meshgrid((np.arange(ground.shape[1]) + .5) / texel - half[0], (np.arange(ground.shape[0]) + .5) / texel - half[1])
            i, j = np.floor((gz - top) / height * cover.shape[0]).astype(int), np.floor((gx - x) / w * cover.shape[1]).astype(int)
            on = (i >= 0) & (j >= 0) & (i < cover.shape[0]) & (j < cover.shape[1])
            thick = np.where(on, cover[np.where(on, i, 0), np.where(on, j, 0)], 0)[..., None]
            ground = ground * (1 - thick) + BL.linear(part['color']) * thick
            own, thick = SITE['powder'][part['id']], thick[..., 0]
            rough, slope = rough * (1 - thick) + own['rough'] ** 2 * thick, slope * (1 - thick[..., None])
            flake, matte = flake * (1 - thick), matte * (1 - thick) + (1 - own['metal']) * thick
            continue
        _, p1, p2 = baked
        lift = min(layer[2] for layer in part['layers'])
        cover, high = np.dstack([p1, p2[..., 1:]]), p2[..., 0]
        solid = cover.sum(-1) > .5
        core = B['spread'](solid.astype(np.float32), BL.RIM, np.minimum) > .5
        high = np.where(solid & ~core, np.maximum(high, B['spread'](high * core, BL.RIM + 1, np.maximum) * .8), high)
        th, tw = high.shape
        X, Z = np.meshgrid(x + (np.arange(tw) + .5) / tw * w, top + (np.arange(th) + .5) / th * height)
        how = SITE['pose'][part['id']]; A, M = pose.state[0, how['index']].astype(float), pose.state[1, how['index']].astype(float)
        a, foot, (ax, az) = A[1] * how['hinge'], how['foot'], how['anchor']
        k = float(BL.smooth(*LID['standUp'], A[1])) if how['hinge'] > 0 else 0.
        qx, qz = ax + np.cos(A[0]) * (X - ax) - np.sin(A[0]) * (Z - az) + M[0], az + np.sin(A[0]) * (X - ax) + np.cos(A[0]) * (Z - az) + M[1]
        gy = pose.ground(qx, qz) * (1 - k) + pose.ground(qx, np.full_like(qz, foot)) * k + M[2] + LID['rest']['tree']
        H, run = high * part['rise'] + lift, qz - foot
        P = np.stack([qx, gy - np.sin(a) * run + np.cos(a) * H, foot + np.cos(a) * run + np.sin(a) * H], -1)
        print(f'  {piece}: stands {np.degrees(a):.1f} deg', flush=True)
        idx = np.arange(th * tw).reshape(th, tw)
        cells = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1)
        ok = solid[:-1, :-1] & solid[1:, :-1] & solid[1:, 1:] & solid[:-1, 1:]
        kind = np.array(['gold', 'silver', 'lacquer', 'paper', 'snow'], dtype=object)[cover.argmax(-1)]
        if 'rock' in str(specs[piece]['mats'].get('dark')): kind[cover.argmax(-1) == 2] = 'rock'
        for m in set(kind[solid]):
            q = cells[ok & (kind[:-1, :-1] == m)]
            if len(q):
                used, back = np.unique(np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), return_inverse=True)
                meshes.setdefault(m, []).append((P.reshape(-1, 3)[used], back.reshape(-1, 3)))
    out = {}
    for m, l in meshes.items():
        n, Vs, Fs = 0, [], []
        for a, f in l: Vs.append(a); Fs.append(f + n); n += len(a)
        V = np.concatenate(Vs); middle, hw, hh = frame[:3]
        on_film = np.stack([(V - middle) @ BR.RIGHT / hw * .5 + .5, .5 - (V - middle) @ BR.UP / hh * .5], -1)
        BL.write_ply(TMP / f'piece-{m}.ply', V, np.concatenate(Fs), on_film)
        out[f'piece-{m}'] = {'type': 'ply', 'filename': str(TMP / f'piece-{m}.ply'), 'b': looks(m)}
    return out, ground, rough, slope, flake, matte


def box(state, looks, frame):
    pose = Pose(state)
    read = lambda n: np.asarray(Image.open(GROUND / f'{n}.png').convert('RGB'), np.float32) / 255
    ground, sides, tilt, kinds = read('albedo') ** 2, read('walls') ** 2, read('tilt'), read('class')
    slope = tilt[..., :2] * 2.5 - 1.25
    wM, wS = kinds[..., 1], kinds[..., 2]
    rough = ALPHA['chip'] + (ALPHA['metal'] - ALPHA['chip']) * wM * (1 - wS) + (ALPHA['sheet'] - ALPHA['chip']) * wS
    leaf = np.maximum(tilt[..., 2], np.maximum(wM, wS))
    parts, ground, rough, slope, flake, matte = pieces(pose, ground, rough, slope, (1 - np.maximum(wM, wS)).clip(0, 1), looks, frame)
    leaf = np.maximum(leaf, 1 - flake) * (1 - matte)  # powder's grains face every way: that share of it is no mirror
    np.save(TMP / 'lid-albedo.npy', ground.astype(np.float16)); np.save(TMP / 'lid-flake.npy', flake.astype(np.float16))
    rx, rz = LID['rim']['halfW'], LID['rim']['halfH']; texel = ground.shape[1] / (2 * half[0])
    grow = [(round((rz - half[1]) * texel),) * 2, (round((rx - half[0]) * texel),) * 2]
    ground, slope, rough, leaf, flake_ = (np.pad(a, grow + [(0, 0)] * (a.ndim - 2), mode='reflect') for a in (ground, slope, rough, leaf, flake))
    n = np.dstack([slope[..., 0], -slope[..., 1], np.ones(slope.shape[:2])]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    raw = lambda a: {'type': 'bitmap', 'bitmap': mi.Bitmap(a.astype(np.float32)), 'raw': True, 'wrap_mode': 'clamp'}
    lid = under_film({'type': 'blendbsdf', 'weight': raw(leaf[..., None]), 'a': {'type': 'diffuse', 'reflectance': picture(ground)},
                      'b': {'type': 'normalmap', 'normalmap': raw(n * .5 + .5), 'bsdf': {'type': 'blendbsdf', 'weight': raw((GLINT * flake_)[..., None]), 'a': metal(picture(ground), raw(rough[..., None])), 'b': metal(picture(ground), ALPHA['glint'])}}})
    xs, zs = np.linspace(-rx, rx, 741), np.linspace(-rz, rz, 481)
    X, Z = np.meshgrid(xs, zs); Y = pose.ground(X, Z)
    idx = np.arange(X.size).reshape(X.shape)
    c = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
    uv = np.stack([(X / rx + 1) / 2, (Z / rz + 1) / 2], -1).reshape(-1, 2)
    BL.write_ply(TMP / 'lid.ply', np.stack([X, Y, Z], -1).reshape(-1, 3), np.concatenate([c[:, [0, 1, 2]], c[:, [0, 2, 3]]]), uv)
    parts['lid'] = {'type': 'ply', 'filename': str(TMP / 'lid.ply'), 'b': lid}
    rim = next(s for s in SITE['shell'] if s['name'] == 'rim'); gold = two(metal(BL.linear(rim['color']), rim['roughness'] ** 2))
    hw, hh = half[0] + 6.5, half[1] + 6.5
    lip = np.array([[a, .35, b] for x0, z0, x1, z1 in ((-rx, -rz, rx, -hh), (-rx, hh, rx, rz), (-rx, -hh, -hw, hh), (hw, -hh, rx, hh)) for a, b in ((x0, z0), (x0, z1), (x1, z1), (x0, z0), (x1, z1), (x1, z0))])
    BL.write_ply(TMP / 'lip.ply', lip, np.arange(len(lip)).reshape(-1, 3))
    parts['lip'] = {'type': 'ply', 'filename': str(TMP / 'lip.ply'), 'face_normals': True, 'b': gold}
    b = SITE['light']['box']
    for i, s in enumerate(SITE['shell']):
        P, uv = np.array(s['at']).reshape(-1, 3), np.array(s['uv']).reshape(-1, 2)
        BL.write_ply(TMP / f'box{i}.ply', P, np.arange(len(P)).reshape(-1, 3), (uv - [b['run'][0], b['foot']]) / [b['run'][1] - b['run'][0], b['top'] - b['foot']])
        look = under_film(metal(picture(sides[::-1]), .33)) if s['nashiji'] else two(metal(BL.linear(s['color']), s['roughness'] ** 2))
        parts[f'box{i}-{s["name"]}'] = {'type': 'ply', 'filename': str(TMP / f'box{i}.ply'), 'face_normals': True, 'b': look}
    return parts


def open_box(state):
    """The box with the lid off (state None: and nowhere near): three.js's materials as the table has them, without the grain and the gold flecks the shader lays over them."""
    assert state is None or state['opening'] > .999
    parts = {}
    for i, s in enumerate(s for s in SITE['inside'] if state or not s['lid']):
        P = np.array(s['at']).reshape(-1, 3)
        BL.write_ply(TMP / f'inside{i}.ply', P, np.arange(len(P)).reshape(-1, 3))
        look = {'type': 'principled', 'base_color': rgb(BL.linear(s['color'])), 'metallic': s['metalness'], 'roughness': max(s['roughness'], .05), 'specular': .5, 'clearcoat': s['clearcoat'], 'clearcoat_gloss': 1 - s['clearcoatRoughness']}
        parts[f'inside{i}-{s["name"]}'] = {'type': 'ply', 'filename': str(TMP / f'inside{i}.ply'), 'face_normals': True, 'b': two(look)}
    return parts


# ---- 相機：和 view.js viewBox 與 plate-shot.mjs 同一個取景
def camera(state, film):
    w, h = state['rect'][2:]
    zoom = float(state['data'].get('zoom') or 1)
    pan = [float(v) for v in (state['data'].get('pan') or '0,0').replace(' ', ',').split(',') if v]
    aspect, base = w / h, SITE['base']
    hw = max(base['w'], base['h'] * aspect); widest = max(base['h'] * 3, 372 * aspect); hw = min(hw, widest) / zoom; hh = hw / aspect
    middle = BR.TARGET + BR.RIGHT * pan[0] + BR.UP * (SITE['rise'] + pan[1])
    back = 1300.
    W, H = round(w * film), round(h * film)
    to_world = mi.ScalarTransform4f().look_at(origin=list(map(float, middle - BR.VIEW * back)), target=list(map(float, middle)), up=[0, 1, 0]).scale([hw, hh * W / H, 1])
    return mi.load_dict({'type': 'orthographic', 'near_clip': 1., 'far_clip': 14000., 'to_world': to_world, 'film': {'type': 'hdrfilm', 'width': W, 'height': H, 'rfilter': {'type': 'box'}}}), (middle, hw, hh, W, H)


def trace(scene, cam, spp, calm, per=16, depth=DEPTH):
    integrator = mi.load_dict({'type': 'path', 'max_depth': depth})
    n = max(3, spp // per); passes = []
    for k in range(n):
        passes.append(np.array(mi.render(scene, sensor=cam, integrator=integrator, spp=per, seed=k))[..., :3].astype(np.float32))
    group = [np.mean(passes[i::8], 0) for i in range(min(8, n))]
    m = np.median(group, 0); total = np.mean([np.minimum(g, 3 * m + 1e-4) for g in group], 0)
    clean = np.array(mi.OptixDenoiser(input_size=[total.shape[1], total.shape[0]])(mi.TensorXf(total.astype(np.float32))))
    return total * (1 - calm) + clean * calm


def sheet_light(time_of):
    """Paper middle radiance without the box: sanity check against room-probe.js MEASURED."""
    sc = mi.load_dict({'type': 'scene', **shoin(time_of)})
    at = np.array([BR.SHOIN['sheet']['at'][0], BR.PAPER_Y, BR.SHOIN['sheet']['at'][1]])
    to_world = mi.ScalarTransform4f().look_at(origin=list(map(float, at - BR.VIEW * 1000)), target=list(map(float, at)), up=[0, 1, 0]).scale([20, 20, 1])
    cam = mi.load_dict({'type': 'orthographic', 'near_clip': 1., 'far_clip': 14000., 'to_world': to_world, 'film': {'type': 'hdrfilm', 'width': 16, 'height': 16, 'rfilter': {'type': 'box'}}})
    return np.array(mi.render(sc, sensor=cam, integrator=mi.load_dict({'type': 'path', 'max_depth': DEPTH}), spp=512))[..., :3].mean((0, 1))


def main():
    parser = argparse.ArgumentParser(parents=[ONLY])
    parser.add_argument('--draft', action='store_true', help='Fast draft (< 1 min): 64 spp, half resolution')
    parser.add_argument('--spp', type=int, default=None)
    parser.add_argument('--film', type=float, default=None)
    parser.add_argument('--tag', default='')
    args = parser.parse_args()
    spp = args.spp if args.spp is not None else (64 if args.draft else 512)
    film = args.film if args.film is not None else (0.5 if args.draft else 1.0)
    t_all = time.time()
    facts = {'season': SEASON, 'ward': WARD, 'spp': spp, 'film': film, 'exposure': SITE['exposure'], 'sheets': {}, 'seconds': {}}
    for name in args.only.split(','):
        assert name.startswith(PLACE + '-'), 'one ward and season at a time'
        time_of = name.split('-')[1]; light = time_of.partition('.')[0]
        state_path = LIVE / f'{name}.json'
        if not state_path.exists():
            raise FileNotFoundError(f'Missing {state_path}; run node tools/box-trace/live.mjs first')
        state = json.loads(state_path.read_text('utf8'))
        cam, frame = camera(state, film)
        solids = open_box(state) if name.endswith('-inside') else box(state, site_looks(live_terms(name, state)), frame)
        t = time.time()
        if time_of not in facts['sheets']:
            sh = sheet_light(time_of)
            facts['sheets'][time_of] = {'rgb': [round(float(v), 6) for v in sh], 'luma': round(float(sh @ BR.LUMA), 6)}
        sc = mi.load_dict({'type': 'scene', **shoin(time_of), **solids})
        shot = trace(sc, cam, spp, .5, per=16 if spp <= 128 else 32)
        exp = float(SITE['exposure'][time_of])
        np.save(OUT / f'{name}{args.tag}.npy', shot.astype(np.float32))
        shown = BR.tone(shot * SITE['white'][time_of], exp, *BR.CURVE[light])  # as the page shows the box and the room behind it
        Image.fromarray((shown * 255 + .5).astype(np.uint8)).save(OUT / f'{name}{args.tag}.png')
        if light == 'night':  # the candle alone, to hold against the live key light and its shadow
            alone = mi.load_dict({'type': 'scene', **shoin(time_of, alone=True), **solids})
            np.savez_compressed(OUT / f'{name}{args.tag}.candle.npz', direct=trace(alone, cam, spp, .5, per=16 if spp <= 128 else 32, depth=2).astype(np.float32))
        dt = round(time.time() - t, 1)
        facts['seconds'][name] = dt
        print(f'{name}: {shot.shape} exp={exp:.4f} sheet_Y={facts["sheets"][time_of]["luma"]:.6f} {dt}s', flush=True)
    facts['total_seconds'] = round(time.time() - t_all, 1)
    (OUT / f'facts{args.tag}.json').write_text(json.dumps(facts, indent=1), 'utf8')
    print(f'done in {facts["total_seconds"]}s', flush=True)


if __name__ == '__main__':
    main()
