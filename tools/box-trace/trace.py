"""Path-traced reference for the lacquer box in the closed shoin room (autumn, W_KITA near view).
Uses scripts/bake-room.py's closed_room(), weather(), outside(), flame_light(), paperExposure from
src/studies/toji/plate/room-probe.js, and three.js r186 NeutralToneMapping.
Run:
    python tools/box-trace/trace.py --draft
    python tools/box-trace/trace.py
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
WARD, SEASON = 'kita', 'autumn'
SITE = json.loads(subprocess.run(['node', str(HERE / 'places.mjs'), f'W_{WARD.upper()}', SEASON], capture_output=True, text=True, encoding='utf8', check=True, cwd=ROOT).stdout)
ROOM, LID, two, rgb, diffuse, principled, picture = BR.ROOM, SITE['lid'], BR.two, BR.rgb, BR.diffuse, BR.principled, BR.picture
half = np.array([LID['picture']['halfW'], LID['picture']['halfH']])
DEPTH = BR.DEPTH

_STATIC_ROOM = None


def shoin(time_of):
    """Closed shoin room and physical lights directly from scripts/bake-room.py."""
    global _STATIC_ROOM
    if _STATIC_ROOM is None:
        _STATIC_ROOM = {}
        BR.desk(_STATIC_ROOM)
        BR.window(_STATIC_ROOM)
        BR.candlestick(_STATIC_ROOM)
    parts = dict(_STATIC_ROOM)
    light = 'day' if time_of == 'day' else 'night'
    BR.sheet_of_paper(parts, time_of)
    BR.closed_room(parts, SEASON, light)
    lamps = {'env': {'type': 'envmap', 'bitmap': mi.Bitmap(BR.outside(SEASON, light))}}
    if time_of == 'night':
        lamps['flame'] = BR.flame_light()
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
matte = lambda c: two({'type': 'diffuse', 'reflectance': rgb(c)})
LOOKS = {'gold': two(metal(BL.GOLD, .17)), 'line': two(metal(BL.GOLD, .07)), 'silver': two(metal(BL.SILVER, .12)), 'lacquer': two(coat(BL.LACQUER, .05)), 'paper': matte(BL.PAPER), 'snow': matte((.84, .83, .80)),
         'rock': two({'type': 'blendbsdf', 'weight': .45, 'a': coat((.05, .03, .015), .08), 'b': metal(BL.GOLD, .3)})}
GLINT = .3   # 閃光那一瓣佔的份量：照網站兩瓣的係數（.45 × 1.25 × 1.9 對 .53 × 1.2）與瓣寬估
FILM = .075  # 漆膜映出的份額：折射率 1.5、視線離法線 56 度的菲涅耳
ALPHA = {'chip': .33,  # 網站金片本體的瓣寬：指數 16（M_CHIP_LOBE）換算
          'metal': .3, 'sheet': .12, 'powder': .35, 'glint': .167,  # 網站金片的閃光：指數 70
          'film': .05}


def under_film(b):
    return two({'type': 'blendbsdf', 'weight': FILM, 'a': b, 'b': metal((1., 1., 1.), ALPHA['film'])})


def pieces(pose, ground, rough, slope, flake):
    """Relief meshes posed from the live state; autumn uses the base ward atlas when no season override exists."""
    B, sheets, meshes = BL.baker(), {}, {}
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
            rough, slope = rough * (1 - thick[..., 0]) + ALPHA['powder'] * thick[..., 0], slope * (1 - thick)
            flake = flake * (1 - thick[..., 0])
            continue
        p0, p1, p2 = baked
        lift = min(layer[2] for layer in part['layers'])
        cover, high, line = np.dstack([p1, p2[..., 1:]]), p2[..., 0], p0[..., 2]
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
        shiny = (kind == 'gold') | (kind == 'rock')
        kind[shiny & (line > .62)], kind[shiny & (line < .28)] = 'line', 'lacquer'
        for m in set(kind[solid]):
            q = cells[ok & (kind[:-1, :-1] == m)]
            if len(q):
                used, back = np.unique(np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), return_inverse=True)
                meshes.setdefault(m, []).append((P.reshape(-1, 3)[used], back.reshape(-1, 3)))
    out = {}
    for m, l in meshes.items():
        n, Vs, Fs = 0, [], []
        for a, f in l: Vs.append(a); Fs.append(f + n); n += len(a)
        BL.write_ply(TMP / f'piece-{m}.ply', np.concatenate(Vs), np.concatenate(Fs))
        out[f'piece-{m}'] = {'type': 'ply', 'filename': str(TMP / f'piece-{m}.ply'), 'b': LOOKS[m]}
    return out, ground, rough, slope, flake


def box(state):
    pose = Pose(state)
    read = lambda n: np.asarray(Image.open(TMP / f'{n}.png').convert('RGB'), np.float32) / 255
    ground, sides, tilt, kinds = read('albedo') ** 2, read('walls') ** 2, read('tilt'), read('class')
    slope = tilt[..., :2] * 2.5 - 1.25
    wM, wS = kinds[..., 1], kinds[..., 2]
    rough = ALPHA['chip'] + (ALPHA['metal'] - ALPHA['chip']) * wM * (1 - wS) + (ALPHA['sheet'] - ALPHA['chip']) * wS
    leaf = np.maximum(tilt[..., 2], np.maximum(wM, wS))
    parts, ground, rough, slope, flake = pieces(pose, ground, rough, slope, (1 - np.maximum(wM, wS)).clip(0, 1))
    leaf = np.maximum(leaf, 1 - flake)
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
    gold = two(metal(np.array((.95, .66, .28)), .16))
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


def neutral_tone(color, exposure=1.0):
    """Exact three.js r186 NeutralToneMapping + sRGB encoding."""
    c = np.maximum(np.asarray(color, np.float32) * float(exposure), 0.0)
    start_compression = 0.8 - 0.04
    desaturation = 0.15
    x = c.min(axis=-1, keepdims=True)
    offset = np.where(x < 0.08, x - 6.25 * x * x, 0.04)
    c = np.maximum(c - offset, 0.0)
    peak = c.max(axis=-1, keepdims=True)
    d = 1.0 - start_compression
    new_peak = 1.0 - (d * d) / np.maximum(peak + d - start_compression, 1e-9)
    compressed = c * (new_peak / np.maximum(peak, 1e-9))
    g = 1.0 - 1.0 / (desaturation * np.maximum(peak - new_peak, 0.0) + 1.0)
    compressed = compressed * (1.0 - g) + new_peak * g
    out = np.where(peak < start_compression, c, compressed)
    return np.clip(BR.srgb(np.clip(out, 0.0, 1.0)), 0.0, 1.0)


def trace(scene, cam, spp, calm, per=16):
    integrator = mi.load_dict({'type': 'path', 'max_depth': DEPTH})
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


SHAPE_LABELS = ('other', 'lid', 'piece-gold', 'piece-silver', 'piece-lacquer', 'piece-line', 'piece-rock', 'piece-paper')


def geometry_map(sc, frame):
    """Primary ray hit info: material/shape id, world xz, height y, and shading normal."""
    middle, hw, hh, W, H = frame
    c, r = np.meshgrid((np.arange(W) + .5) / W * 2 - 1, 1 - (np.arange(H) + .5) / H * 2)
    O = (middle - BR.VIEW * 1300 + (c * hw)[..., None] * BR.RIGHT + (r * hh)[..., None] * BR.UP).reshape(-1, 3).astype(np.float32)
    si = sc.ray_intersect(mi.Ray3f(mi.Point3f(*O.T), mi.Vector3f(*[float(v) for v in BR.VIEW])))
    P = np.array(si.p).T.reshape(H, W, 3).astype(np.float32)
    N = np.array(si.n).T.reshape(H, W, 3).astype(np.float32)
    valid = np.array(si.is_valid()).reshape(H, W)
    by_id = {s.id(): s for s in sc.shapes()}
    mat_id = np.zeros((H, W), np.uint8)
    for idx, label in enumerate(SHAPE_LABELS[1:], 1):
        if label in by_id:
            hit = np.array(si.shape == mi.ShapePtr(by_id[label])).reshape(H, W)
            mat_id[hit] = idx
    return {'mat_id': mat_id, 'at': P[..., [0, 2]], 'high': P[..., 1], 'normal': N, 'valid': valid, 'labels': np.array(SHAPE_LABELS)}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--draft', action='store_true', help='Fast draft (< 1 min): 64 spp, half resolution')
    parser.add_argument('--spp', type=int, default=None)
    parser.add_argument('--film', type=float, default=None)
    parser.add_argument('--only', default='kita-day-near,kita-night-near')
    parser.add_argument('--tag', default='')
    args = parser.parse_args()
    spp = args.spp if args.spp is not None else (64 if args.draft else 512)
    film = args.film if args.film is not None else (0.5 if args.draft else 1.0)
    t_all = time.time()
    facts = {'season': SEASON, 'ward': WARD, 'spp': spp, 'film': film, 'exposure': SITE['exposure'], 'sheets': {}, 'seconds': {}}
    for name in args.only.split(','):
        time_of = 'day' if 'day' in name else 'night'
        state_path = LIVE / f'{name}.json'
        if not state_path.exists():
            raise FileNotFoundError(f'Missing {state_path}; run node tools/box-trace/live.mjs first')
        state = json.loads(state_path.read_text('utf8'))
        cam, frame = camera(state, film)
        solids = box(state)
        t = time.time()
        if time_of not in facts['sheets']:
            sh = sheet_light(time_of)
            facts['sheets'][time_of] = {'rgb': [round(float(v), 6) for v in sh], 'luma': round(float(sh @ BR.LUMA), 6)}
        sc = mi.load_dict({'type': 'scene', **shoin(time_of), **solids})
        shot = trace(sc, cam, spp, .5, per=16 if spp <= 128 else 32)
        exp = float(SITE['exposure'][time_of])
        np.save(OUT / f'{name}{args.tag}.npy', shot.astype(np.float32))
        shown = neutral_tone(shot, exp)
        Image.fromarray((shown * 255 + .5).astype(np.uint8)).save(OUT / f'{name}{args.tag}.png')
        geom = geometry_map(sc, frame)
        np.savez_compressed(OUT / f'{name}{args.tag}.seen.npz', **geom)
        dt = round(time.time() - t, 1)
        facts['seconds'][name] = dt
        print(f'{name}: {shot.shape} exp={exp:.4f} sheet_Y={facts["sheets"][time_of]["luma"]:.6f} {dt}s', flush=True)
    facts['total_seconds'] = round(time.time() - t_all, 1)
    (OUT / f'facts{args.tag}.json').write_text(json.dumps(facts, indent=1), 'utf8')
    print(f'done in {facts["total_seconds"]}s', flush=True)


if __name__ == '__main__':
    main()
