"""The warosoku's flame in the air of a room, worked out as the flow of hot gas it is: twelve seconds that run into themselves.

A diffusion flame at low Mach number. The gas is told by its mixture fraction (the share of it that came off the wick), which gives its temperature
where fuel and air have met and burnt (a flame sheet, Burke and Schumann 1928); hot gas is light and rises; it swells where it is heated; soot
forms on the rich side of the sheet, drifts from the heat, burns off in the sheet, and cools the flame by what it shines. What moves it is the
air of the room, a few cm/s, and the wick, which feeds it unevenly. Both repeat every PERIOD seconds, and a flame this small forgets within one,
so the second time round ends where it began (checked). candle-flame.py holds the candle's own numbers (burning rate, wick, temperatures, soot)
and how soot shines; bake-flame.py makes the pictures.

Run:  <venv>/python scripts/flame-sim.py [--out .shots/flame] [--seconds N] [--still]      needs warp-lang and an NVIDIA GPU
"""
import argparse
import importlib.util
import json
import math
import sys
import time
from pathlib import Path

import numpy as np
import warp as wp

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('candle_flame', ROOT / 'scripts/candle-flame.py')
CF = importlib.util.module_from_spec(spec); sys.modules[spec.name] = CF; spec.loader.exec_module(CF)
WAX = CF.PRESETS['WAROSOKU']

PERIOD, RATE = 12, 24                     # seconds, pictures a second
STEPS = 288                               # of the flow to a picture: short enough for the heat to spread stably over CELL
CELL = .8e-3                              # m
SIZE = (84, 128, 84)                      # cells: 67 mm square, 102 mm high; in a narrower one the air drawn in from the sides upsets the flame
STUB, STUB_R = 9e-3, 9e-3                 # m: how much of the candle stands in the air worked out, and its radius at the top
LID = 18.                                 # cells under the open top where the flow is calmed, or air falling back in there grows without end
KEEP = (20, 80)                           # cells kept to each side of the axis (whole width) and up from the wax

T0, GRAVITY = 298., 9.81
RHO0, NU0 = 1.184, 1.56e-5
D0 = 2.2e-5                               # m2/s: heat's in air, for fuel and heat alike (Lewis number 1)
Z_ST = 1 / (1 + WAX.stoich_air_fuel_mol * .02897 / WAX.fuel_molar_mass_kg_mol)
T_FLAME = 2160.                           # K, the sheet before it loses what the soot shines
RICH = 2.2                                # how the rich side cools toward the wick: fuel breaking up takes heat
CP, SIGMA, C2 = 1300., 5.67e-8, .014388
SOOT_RHO = 1800.
T_WAX = 345.
# The share of candle-flame.py's burning rate (an estimate). Left to itself in still air this flame starts to throb, 11 times a second, once it
# burns more than some .6 of that; candles are measured to throb at 10 to 12 Hz when a few burn together, and one alone stands still. So a little
# under: it stands, and flutters for a moment when the air has pushed it.
BURNS = .6
DRIFT = .54                               # thermophoresis: soot leaves the heat at DRIFT * viscosity * grad T / T
# Soot by mixture fraction and temperature, after the shape of Lautenberger et al., Fire and Materials 2005: over the sheet's own fraction it forms
# between the first and the last of these, most at the middle; it burns off below. Rates in kg/m3/s, set so the flame holds candle-flame.py's soot.
FORM, FORM_T, FORM_RATE = wp.vec3f(1.05, 1.9, 3.2), wp.vec3f(1350., 1620., 1950.), .3
BURN, BURN_T, BURN_RATE = wp.vec3f(.35, .85, 1.12), 1200., 4.


def moods(seed, slowest, fastest, falls):
    """What wanders and comes back after PERIOD: sines that fit it whole, weaker the quicker. -> value and slope at time t, spread 1."""
    r = np.random.default_rng(seed)
    n = np.arange(max(1, round(slowest * PERIOD)), round(fastest * PERIOD) + 1)
    a, p, w = n ** -falls * r.uniform(.6, 1.4, n.size), r.uniform(0, 2 * np.pi, n.size), 2 * np.pi * n / PERIOD
    a /= math.sqrt((a * a).sum() / 2)
    return lambda t: (float((a * np.sin(w * t + p)).sum()), float((a * w * np.cos(w * t + p)).sum()))


AIR = (moods(3, .08, 2.6, .85), moods(8, .08, 2.6, .85))
AIR_SPEED = (.032, .020)                  # m/s, x (across the picture) and z: a closed room with people in it
FEED, FEED_SWING = moods(5, .25, 3.2, .5), .07


def hot(z):
    """The gas's temperature where all that can burn has."""
    lean = T0 + (T_FLAME - T0) * z / Z_ST
    rich = WAX.t_wick_vapor_K + (T_FLAME - WAX.t_wick_vapor_K) * np.clip((1 - z) / (1 - Z_ST), 0, 1) ** RICH
    s = 26.  # K: rounds the peak
    return -s * np.logaddexp(-lean / s, -rich / s)


TABLE = 2048  # of hot(), fine where it bends: by the square root of z
_z = np.linspace(0, 1, TABLE) ** 2
_h = hot(_z); _s = np.gradient(_h, _z)

wp.init()
wp.set_module_options({'enable_backward': False, 'fast_math': True})
V3 = wp.vec3f
NX, NY, NZ = SIZE


@wp.struct
class World:
    solid: wp.array3d(dtype=wp.int32)  # 1 candle, 2 wick
    hot: wp.array(dtype=wp.vec2f)
    dt: float
    air: V3        # the room's air now, m/s
    push: V3       # and how it changes, m/s2
    feed: float    # kg/m3/s off the wick


@wp.func
def heat(W: World, z: float):
    x = wp.sqrt(wp.clamp(z, 0., 1.)) * float(TABLE - 1); i = wp.min(int(x), TABLE - 2)
    return wp.lerp(W.hot[i], W.hot[i + 1], x - float(i))


@wp.func
def cl(i: int, n: int):
    return wp.clamp(i, 0, n - 1)


@wp.func
def warm(t: float):
    return wp.pow(t / T0, .7)


@wp.func
def up3(a: float, b: float, c: float, d: float, e: float, u: float):
    """u * slope, third order, leaning upwind. c is here."""
    return (u * (a - 8. * b + 8. * d - e) + wp.abs(u) * (a - 4. * b + 6. * c - 4. * d + e)) / (12. * CELL)


@wp.func
def S(q: wp.array3d(dtype=V3), i: int, j: int, k: int):
    return q[cl(i, NX), cl(j, NY), cl(k, NZ)]


@wp.func
def bump(x: float, a: float, m: float, b: float):
    return wp.where(x < m, wp.smoothstep(a, m, x), 1. - wp.smoothstep(m, b, x))


@wp.kernel
def scalars(W: World, q: wp.array3d(dtype=V3), T: wp.array3d(dtype=float), vel: wp.array3d(dtype=V3), out: wp.array3d(dtype=V3), swell: wp.array3d(dtype=float)):
    """q: mixture fraction, heat lost (K), soot (its share of the mass, as the volume fraction in ppm it would be in cold air: the gas carries it so, however it swells)."""
    i, j, k = wp.tid()
    kind = W.solid[i, j, k]
    if kind == 1:
        out[i, j, k] = V3(0., T0 - T_WAX, 0.); swell[i, j, k] = 0.
        return
    c, t = q[i, j, k], T[i, j, k]
    fv = c[2] * T0 / t
    rho = RHO0 * T0 / t
    a, b = vel[i, j, k], V3(vel[i + 1, j, k][0], vel[i, j + 1, k][1], vel[i, j, k + 1][2])
    u = .5 * (a + b)
    grad = V3(0., 0., 0.); flow = V3(0., 0., 0.); spread = V3(0., 0., 0.); drift = 0.
    here = RHO0 * D0 * warm(t)
    for ax in range(3):
        e = wp.vec3i(int(ax == 0), int(ax == 1), int(ax == 2))
        m2, m1 = S(q, i - 2 * e[0], j - 2 * e[1], k - 2 * e[2]), S(q, i - e[0], j - e[1], k - e[2])
        p1, p2 = S(q, i + e[0], j + e[1], k + e[2]), S(q, i + 2 * e[0], j + 2 * e[1], k + 2 * e[2])
        im, jm, km, ip, jp, kp = cl(i - e[0], NX), cl(j - e[1], NY), cl(k - e[2], NZ), cl(i + e[0], NX), cl(j + e[1], NY), cl(k + e[2], NZ)
        tm, tp = 1. * T[im, jm, km], 1. * T[ip, jp, kp]
        sm, sp = W.solid[im, jm, km] == 1, W.solid[ip, jp, kp] == 1
        if sm:  # nothing goes into the wax but heat
            m1 = V3(c[0], heat(W, c[0])[0] - T_WAX, c[2]); m2 = m1
        if sp:
            p1 = V3(c[0], heat(W, c[0])[0] - T_WAX, c[2]); p2 = p1
        for f in range(3):
            flow[f] = flow[f] + up3(m2[f], m1[f], c[f], p1[f], p2[f], u[ax])
        fm, fp = .5 * (here + RHO0 * D0 * warm(tm)), .5 * (here + RHO0 * D0 * warm(tp))
        spread += (fp * (p1 - c) - fm * (c - m1)) / (CELL * CELL * rho)
        # soot rides the gas and drifts from the heat
        vp = -DRIFT * NU0 * warm(.5 * (t + tp)) * 2. * (tp - t) / (CELL * (t + tp))  # times density over the cold air's
        vm = -DRIFT * NU0 * warm(.5 * (t + tm)) * 2. * (t - tm) / (CELL * (t + tm))
        gp = wp.where(sp, 0., wp.where(vp > 0., c[2] * vp, p1[2] * vp)); gm = wp.where(sm, 0., wp.where(vm > 0., m1[2] * vm, c[2] * vm))
        drift += (gp - gm) / CELL
    spread[2] = -drift * RHO0 / rho  # its own spreading is next to none
    feed = wp.where(kind == 2, W.feed, 0.)
    x = c[0] / Z_ST
    make = FORM_RATE * bump(x, FORM[0], FORM[1], FORM[2]) * bump(t, FORM_T[0], FORM_T[1], FORM_T[2])
    lose = BURN_RATE * bump(x, BURN[0], BURN[1], BURN[2]) * wp.smoothstep(BURN_T, BURN_T + 300., t) * wp.min(fv / .5, 1.)
    if x < BURN[0] and t > BURN_T:
        lose = 0.
    shine = 4. * (3.83 * 4.9 * fv * 1.e-6 * t / C2) * SIGMA * wp.pow(t, 4.) / (rho * CP)
    d = V3(spread[0] + feed * (1. - c[0]) / rho, spread[1] + shine, spread[2] + (make - lose) / SOOT_RHO * 1.e6 * RHO0 / rho - feed * c[2] / rho)
    slope = heat(W, c[0])[1]
    div = (slope * d[0] - d[1]) / t
    n = c + W.dt * (d - flow)
    n[0] = wp.clamp(n[0], 0., 1.); n[2] = wp.max(n[2], 0.)
    h = heat(W, n[0])[0]
    if kind == 2:  # the wick keeps to where the wax boils
        n[1] = wp.lerp(n[1], h - WAX_T, wp.min(W.dt * 400., 1.))
    n[1] = wp.clamp(n[1], h - T_FLAME, h - T0)
    edge = wp.min(wp.min(i, NX - 1 - i), wp.min(wp.min(k, NZ - 1 - k), j))
    if edge < 2:  # what comes in from the sides is the room's air
        n = V3(0., 0., 0.)
    out[i, j, k] = n
    swell[i, j, k] = wp.where(edge < 2, 0., div + feed / rho)


WAX_T = WAX.t_wick_vapor_K


@wp.kernel
def warmth(W: World, q: wp.array3d(dtype=V3), T: wp.array3d(dtype=float)):
    i, j, k = wp.tid()
    T[i, j, k] = wp.where(W.solid[i, j, k] == 1, T_WAX, wp.clamp(heat(W, q[i, j, k][0])[0] - q[i, j, k][1], T0, T_FLAME))


@wp.func
def F(v: wp.array3d(dtype=V3), i: int, j: int, k: int, c: int):
    return v[wp.clamp(i, 0, NX - 1 + int(c == 0)), wp.clamp(j, 0, NY - 1 + int(c == 1)), wp.clamp(k, 0, NZ - 1 + int(c == 2))][c]


@wp.func
def Tf(T: wp.array3d(dtype=float), i: int, j: int, k: int, c: int):
    return .5 * (T[cl(i, NX), cl(j, NY), cl(k, NZ)] + T[cl(i - int(c == 0), NX), cl(j - int(c == 1), NY), cl(k - int(c == 2), NZ)])


@wp.kernel
def push(W: World, v: wp.array3d(dtype=V3), T: wp.array3d(dtype=float), out: wp.array3d(dtype=V3)):
    i, j, k = wp.tid()
    n = V3(0., 0., 0.)
    for c in range(3):
        if (i == NX and c != 0) or (j == NY and c != 1) or (k == NZ and c != 2):
            continue
        a, b, g = i - int(c == 0), j - int(c == 1), k - int(c == 2)
        kind = wp.max(int(W.solid[cl(i, NX), cl(j, NY), cl(k, NZ)] == 1), int(W.solid[cl(a, NX), cl(b, NY), cl(g, NZ)] == 1))
        if kind == 1:
            continue
        t = Tf(T, i, j, k, c); rho = RHO0 * T0 / t; mu = RHO0 * NU0 * warm(t)
        here = v[i, j, k][c]
        lid = wp.max(0., 1. - float(NY - j) / LID)  # toward the open top
        extra = wp.max(0., wp.min(4.e-4 * lid * lid, 6.e-4 - mu / rho))
        s = 0.; visc = 0.
        for ax in range(3):
            e = wp.vec3i(int(ax == 0), int(ax == 1), int(ax == 2))
            if ax == c:
                u = here
            else:  # the other component, the mean of the four round this face
                u = .25 * (F(v, i, j, k, ax) + F(v, i + e[0], j + e[1], k + e[2], ax) + F(v, a, b, g, ax) + F(v, a + e[0], b + e[1], g + e[2], ax))
            m1, p1 = F(v, i - e[0], j - e[1], k - e[2], c), F(v, i + e[0], j + e[1], k + e[2], c)
            s += up3(F(v, i - 2 * e[0], j - 2 * e[1], k - 2 * e[2], c), m1, here, p1, F(v, i + 2 * e[0], j + 2 * e[1], k + 2 * e[2], c), u)
            mp, mm_ = .5 * (mu + RHO0 * NU0 * warm(Tf(T, i + e[0], j + e[1], k + e[2], c))), .5 * (mu + RHO0 * NU0 * warm(Tf(T, i - e[0], j - e[1], k - e[2], c)))
            visc += (mp * (p1 - here) - mm_ * (here - m1)) / (CELL * CELL * rho) + extra * (p1 - 2. * here + m1) / (CELL * CELL)
        acc = visc - s + W.push[c] * RHO0 / rho
        if c == 1:
            acc += GRAVITY * (RHO0 - rho) / rho
        x = here + W.dt * acc
        if W.solid[cl(i, NX), cl(j, NY), cl(k, NZ)] == 2 and W.solid[cl(a, NX), cl(b, NY), cl(g, NZ)] == 2:
            x = x / (1. + W.dt * 1500.)  # the wick is in the way
        edge = wp.min(wp.min(i, NX - i), wp.min(wp.min(k, NZ - k), j))
        if edge < 5 and c != 1:
            x = wp.lerp(x, W.air[c], W.dt * 30. * (1. - float(edge) / 5.))
        elif edge < 5:
            x = x / (1. + W.dt * 10. * (1. - float(edge) / 5.))
        if c != 1:
            x = wp.lerp(x, W.air[c], W.dt * 40. * lid)
        elif x < 0.:
            x = x / (1. + W.dt * 400. * lid)
        n[c] = x
    out[i, j, k] = n


@wp.kernel
def openings(W: World, T: wp.array3d(dtype=float), b: wp.array3d(dtype=V3)):
    """1 / density on each cell's lower faces, 0 against the candle."""
    i, j, k = wp.tid()
    n = V3(0., 0., 0.)
    for c in range(3):
        if (i == NX and c != 0) or (j == NY and c != 1) or (k == NZ and c != 2):
            continue
        if W.solid[cl(i, NX), cl(j, NY), cl(k, NZ)] != 1 and W.solid[cl(i - int(c == 0), NX), cl(j - int(c == 1), NY), cl(k - int(c == 2), NZ)] != 1:
            n[c] = Tf(T, i, j, k, c) / (RHO0 * T0)
    b[i, j, k] = n


@wp.func
def P(p: wp.array3d(dtype=float), i: int, j: int, k: int, here: float):
    if i < 0 or j < 0 or k < 0 or i >= NX or j >= NY or k >= NZ:
        return -here  # nothing on the face itself: the room
    return p[i, j, k]


@wp.kernel
def relax(p: wp.array3d(dtype=float), b: wp.array3d(dtype=V3), v: wp.array3d(dtype=V3), swell: wp.array3d(dtype=float), dt: float, colour: int):
    i, j, half = wp.tid()
    k = 2 * half + ((i + j + colour) & 1)
    if k >= NZ:
        return
    lo, hi = b[i, j, k], V3(b[i + 1, j, k][0], b[i, j + 1, k][1], b[i, j, k + 1][2])
    total = lo[0] + lo[1] + lo[2] + hi[0] + hi[1] + hi[2]
    if total == 0.:
        return
    a, c = v[i, j, k], V3(v[i + 1, j, k][0], v[i, j + 1, k][1], v[i, j, k + 1][2])
    rhs = ((c[0] - a[0] + c[1] - a[1] + c[2] - a[2]) / CELL - swell[i, j, k]) * CELL * CELL / dt
    here = p[i, j, k]
    around = lo[0] * P(p, i - 1, j, k, here) + hi[0] * P(p, i + 1, j, k, here) + lo[1] * P(p, i, j - 1, k, here) + hi[1] * P(p, i, j + 1, k, here) + lo[2] * P(p, i, j, k - 1, here) + hi[2] * P(p, i, j, k + 1, here)
    p[i, j, k] = here + 1.6 * ((around - rhs) / total - here)


@wp.kernel
def let(p: wp.array3d(dtype=float), b: wp.array3d(dtype=V3), v: wp.array3d(dtype=V3), dt: float):
    i, j, k = wp.tid()
    n = v[i, j, k]
    for c in range(3):
        if (i == NX and c != 0) or (j == NY and c != 1) or (k == NZ and c != 2):
            continue
        a, d, g = i - int(c == 0), j - int(c == 1), k - int(c == 2)
        if a < 0 or d < 0 or g < 0:
            low = -p[i, j, k]; high = p[i, j, k]
        elif i == NX or j == NY or k == NZ:
            low = p[a, d, g]; high = -low
        else:
            low = p[a, d, g]; high = p[i, j, k]
        n[c] = n[c] - dt * b[i, j, k][c] * (high - low) / CELL
    v[i, j, k] = n


def world():
    x, y, z = np.meshgrid(*((np.arange(n) + .5) * CELL for n in SIZE), indexing='ij')
    r = np.hypot(x - SIZE[0] * CELL / 2, z - SIZE[2] * CELL / 2)
    kind = np.where((y < STUB) & (r < STUB_R), 1, 0)
    wick = (y >= STUB) & (y < STUB + WAX.wick_height_m) & (r < WAX.wick_radius_m)
    kind[wick] = 2
    W = World()
    W.solid = wp.array(kind.astype(np.int32)); W.hot = wp.array(np.stack([_h, _s], 1).astype(np.float32), dtype=wp.vec2f)
    W.dt = 1 / (RATE * STEPS)
    return W, BURNS * WAX.mass_burn_rate_kg_s / (wick.sum() * CELL ** 3)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', default=str(ROOT / '.shots/flame'))
    parser.add_argument('--seconds', type=float, default=2 * PERIOD, help='of the flow; the last PERIOD of them are kept')
    parser.add_argument('--still', action='store_true', help='no air, an even wick: the last second of the flame left to itself')
    parser.add_argument('--sweeps', type=int, default=10)
    args = parser.parse_args()
    out = Path(args.out); out.mkdir(parents=True, exist_ok=True)
    W, feed = world()
    q, q2 = (wp.zeros(SIZE, dtype=V3) for _ in 'ab')
    T, swell, p = wp.full(SIZE, T0, dtype=float), wp.zeros(SIZE), wp.zeros(SIZE)
    faces = (NX + 1, NY + 1, NZ + 1)
    v, v2, b = (wp.zeros(faces, dtype=V3) for _ in 'abc')
    pictures, kept, start = round(args.seconds * RATE), [], time.time()
    first = None
    for n in range(pictures):
        for m in range(STEPS):
            t = (n * STEPS + m) * W.dt
            grow = min(1, t / .25)
            if args.still:
                W.air, W.push, W.feed = V3(0, 0, 0), V3(0, 0, 0), feed * grow
            else:
                (ax, sx), (az, sz) = AIR[0](t), AIR[1](t)
                W.air, W.push = V3(AIR_SPEED[0] * ax, 0, AIR_SPEED[1] * az), V3(AIR_SPEED[0] * sx, 0, AIR_SPEED[1] * sz)
                W.feed = feed * grow * (1 + FEED_SWING * FEED(t)[0])
            wp.launch(scalars, SIZE, [W, q, T, v], [q2, swell]); q, q2 = q2, q
            wp.launch(push, faces, [W, v, T], [v2]); v, v2 = v2, v
            wp.launch(warmth, SIZE, [W, q], [T])
            wp.launch(openings, faces, [W, T], [b])
            for s in range(args.sweeps):
                wp.launch(relax, (NX, NY, (NZ + 1) // 2), [p, b, v, swell, W.dt, 0]); wp.launch(relax, (NX, NY, (NZ + 1) // 2), [p, b, v, swell, W.dt, 1])
            wp.launch(let, faces, [p, b, v, W.dt])
        if n % RATE == RATE - 1 or n >= pictures - PERIOD * RATE or args.still:
            t_, q_ = T.numpy(), q.numpy()
            if not all(np.isfinite(a).all() for a in (q_, t_, v.numpy())):
                raise SystemExit(f'it blew up in picture {n}')
            j0 = round(STUB / CELL); a, c = SIZE[0] // 2 - KEEP[0], SIZE[0] // 2 + KEEP[0]
            field = np.stack([t_[a:c, j0:j0 + KEEP[1], a:c], q_[a:c, j0:j0 + KEEP[1], a:c, 2] * T0 / t_[a:c, j0:j0 + KEEP[1], a:c]], -1).astype(np.float16)
            if n == pictures - PERIOD * RATE - 1:
                first = field
            if n >= pictures - PERIOD * RATE or args.still:
                kept = [*kept[-(RATE - 1):], field] if args.still else [*kept, field]
            if n % RATE == RATE - 1:
                ys = np.nonzero((q_[..., 0] > Z_ST).any((0, 2)))[0]; up = v.numpy()[..., 1].max()
                print(f'{(n + 1) / RATE:5.1f} s  sheet {(ys.max(initial=0) + 1) * CELL * 1e3 - STUB * 1e3:.1f} mm  {t_.max():.0f} K  soot {(q_[..., 2] * T0 / t_).max():.2f} ppm  rises {up:.2f} m/s  {time.time() - start:.0f} s', flush=True)
    a = np.stack(kept)
    np.save(out / ('still.npy' if args.still else 'fields.npy'), a)
    if first is not None and not args.still:
        gap = np.abs(first[..., 1].astype(float) - a[-1, ..., 1]).sum() / a[-1, ..., 1].astype(float).sum()
        print('the loop closes to', round(gap, 4), 'of the soot')
    (out / 'facts.json').write_text(json.dumps({'cell_mm': CELL * 1e3, 'period': PERIOD, 'rate': RATE, 'shape': a.shape}), 'utf8')


if __name__ == '__main__':
    main()
