// What lies in the box: the handscrolls in its well, the stack of ryoshi and the wrapped papers in its tray. Triangles only, handed to
// `v(position, normal, uv, material, part, open)` of box.js. Plate units: 1 is .537 mm (the lid's 745 are 400 mm).
import {normalize} from '../geometry.js';

/** The tray resting in the left of the box: its middle, half sizes out and in, rim, floor and foot. */
export const TRAY = Object.freeze({x: -236, halfW: 118, halfH: 224, inW: 113, inH: 219, top: -42, floor: -72, foot: -77});

/** Material ids of what lies in the box (BOX_MATERIALS, three-pack.js). Three papers cover the scrolls: undyed with gold dust, clove-dyed, dark indigo. */
/** @type {Readonly<Record<'paper' | 'gold' | 'edges' | 'cord' | 'clove' | 'indigo', number>>} */
export const CONTENT = Object.freeze({paper: 23, gold: 24, edges: 25, cord: 27, clove: 29, indigo: 30});

/**
 * A handscroll, as every one of them is made: the paper's x span, how far the cover's end steps over itself, the thin bamboo in that end
 * (hasso), the flat cord tied round the middle, the title slip and the ends of the rod. `lift` is the highest any of it stands off the paper.
 */
export const SCROLL = Object.freeze({
  paper: Object.freeze([-88, 300]), step: .9, hasso: Object.freeze({wide: 5.4, high: 1.5}),
  cord: Object.freeze({wide: 5, pitch: 5.4, turns: 3, thick: .8, loop: 17}),
  slip: Object.freeze({from: 12, long: 96, wide: 12, thick: .35, behind: 4}),
  rod: Object.freeze({core: 6.5, neck: 7.4, flare: 9, out: 15}), dished: 2.2, lift: 2.4,
});

/**
 * The scrolls side by side, back to front: radius, which paper covers it, how far along x it was put down, and where its cover ends, in
 * radians from the top toward the viewer. They fill the well: the thickest is as deep as the box lets it lie, and what is left over is shared
 * out between them. An odd number, so that one is the middle one.
 */
/** @type {ReadonlyArray<readonly [number, 'paper' | 'clove' | 'indigo', number, number]>} */
const LAID = [
  [22.2, 'clove', 3, .75], [22.9, 'paper', -2, .55], [21.6, 'paper', 4, .95], [22.7, 'indigo', -4, .6],
  [23, 'paper', 0, .7], [22, 'clove', 5, .5], [22.9, 'paper', -3, .85], [21.4, 'indigo', 2, .65], [22.5, 'paper', -1, .8],
];

/**
 * Where each scroll lies, on its cord, in a box whose inside is `inside`: axis, radius, x span of its paper.
 * @param {{halfW: number, halfH: number, top: number, floor: number}} inside
 */
export function layScrolls(inside) {
  const between = (2 * inside.halfH - LAID.reduce((sum, [r]) => sum + 2 * r, 0)) / (LAID.length + 1);
  let z = -inside.halfH;
  const rolls = LAID.map(([radius, cover, dx, seam]) => {
    z += between + radius;
    const roll = {y: inside.floor + SCROLL.cord.thick + radius, z, radius, cover, seam, paper: SCROLL.paper.map(x => x + dx)};
    z += radius;
    return roll;
  });
  if (between <= 0) throw new Error('the scrolls do not fit the box');
  return Object.freeze(rolls.map(roll => Object.freeze(roll)));
}

/** Share of light that comes back out of a cleft between papers for what goes in: their own reflectance. */
const PAPER_BACK = .5;
/** How much of the light over the box reaches a point of the cross-section, by the cosine, and what the papers round it send back. */
function openness(rolls, inside, self, z, y, nz, ny) {
  const RAYS = 24;
  let open = 0, all = 0;
  for (let i = 0; i < RAYS; i++) {
    const a = ((i + .5) / RAYS - .5) * Math.PI, c = Math.cos(a), s = Math.sin(a), dz = nz * c - ny * s, dy = ny * c + nz * s;
    all += c;
    if (dy <= 1e-3) continue;
    const wall = z + dz * (inside.top - y) / dy;
    if (Math.abs(wall) > inside.halfH) continue;
    const hit = rolls.some(o => { if (o === self) return false; const oz = o.z - z, oy = o.y - y, t = oz * dz + oy * dy; return t > 0 && (oz * oz + oy * oy - t * t) < o.radius ** 2; });
    if (!hit) open += c;
  }
  open /= all;
  return open / (1 - PAPER_BACK * (1 - open));
}

/** Draws the scrolls. partOf(i): the part id of scroll i, which can then be taken out by itself. */
export function drawScrolls(v, rolls, inside, partOf) {
  rolls.forEach((roll, index) => {
    const part = partOf(index), {radius: R, y: Y, z: Z, seam, paper: [P0, P1]} = roll, cover = CONTENT[roll.cover], TURN = 2 * Math.PI;
    const quad = (a, b, c, d, mat) => { for (const p of [a, b, c, a, c, d]) v(p[0], p[1], p[2], mat, part, p[3]); };
    // The cover winds in: its radius falls by SCROLL.step from its end round to under it.
    const at = angle => { const k = (((angle - seam) / TURN) % 1 + 1) % 1; return R - SCROLL.step * k; };
    const known = new Map();
    const lit = angle => {
      const key = Math.round(angle * 50);
      if (!known.has(key)) known.set(key, openness(rolls, inside, roll, Z + Math.sin(angle) * R, Y + Math.cos(angle) * R, Math.sin(angle), Math.cos(angle)));
      return known.get(key);
    };
    /** A point `lift` over the cover: x along it, s round it from the top toward the viewer, as if it were laid flat. */
    const on = (x, s, lift, tilt = 0) => {
      const a = s / R, r = at(a) + lift, n = a + tilt;
      return [[x, Y + Math.cos(a) * r, Z + Math.sin(a) * r], [0, Math.cos(n), Math.sin(n)], [x, s], lit(a)];
    };
    const SIDES = 32;
    for (let i = 0; i < SIDES; i++) {
      const a = seam + (i + 1e-4) / SIDES * TURN, b = seam + (i + 1 - 1e-4) / SIDES * TURN;
      quad(on(P0, a * R, 0), on(P1, a * R, 0), on(P1, b * R, 0), on(P0, b * R, 0), cover);
    }
    // The hasso: a low round bar along the cover's end.
    const {wide, high} = SCROLL.hasso, STEPS = 5, bar = k => { const t = k / STEPS * Math.PI; return [seam * R - wide / 2 * Math.cos(t), high * Math.sin(t), -(Math.PI / 2 - t) * .8]; };
    for (let k = 0; k < STEPS; k++) {
      const [s0, h0, t0] = bar(k), [s1, h1, t1] = bar(k + 1);
      quad(on(P0, s0, h0, t0), on(P1, s0, h0, t0), on(P1, s1, h1, t1), on(P0, s1, h1, t1), cover);
    }
    const EDGE_OPEN = .55; // the light left where a band meets the cover or the next turn of it
    /** A flat band along points [x, s] of the cover, `half` wide to either side, standing `lift` off it, its two edges closed down to the cover. */
    const ribbon = (points, half, lift, mat) => {
      const edge = points.map(([x, s], i) => {
        const [ax, as] = points[Math.max(i - 1, 0)], [bx, bs] = points[Math.min(i + 1, points.length - 1)], d = Math.hypot(bx - ax, bs - as) || 1;
        return [[x + (bs - as) / d * half, s - (bx - ax) / d * half], [x - (bs - as) / d * half, s + (bx - ax) / d * half]];
      });
      const h = i => typeof lift === 'function' ? lift(points[i]) : lift;
      const ACROSS = Math.ceil(half / 1.5), mix = ([a, b], t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; // it bends with the cover it lies on
      for (let i = 0; i + 1 < points.length; i++) {
        const [a, b] = edge[i], [d, c] = edge[i + 1];
        for (let k = 0; k < ACROSS; k++) {
          const s = k / ACROSS, t = (k + 1) / ACROSS;
          const p = (j, t) => { const q = on(...mix(edge[j], t), h(j)); if (t % 1 === 0) q[3] *= EDGE_OPEN; return q; };
          quad(p(i, s), p(i, t), p(i + 1, t), p(i + 1, s), mat);
        }
        quad(on(...a, -.2), on(...a, h(i)), on(...d, h(i + 1)), on(...d, -.2), mat);
        quad(on(...b, -.2), on(...b, h(i)), on(...c, h(i + 1)), on(...c, -.2), mat);
      }
    };
    const middle = (P0 + P1) / 2, {wide: cw, pitch, turns, thick, loop} = SCROLL.cord, around = 2 * Math.PI * R;
    const over = ([, s]) => thick + (Math.abs(((s / R - seam + Math.PI) % TURN + TURN) % TURN - Math.PI) < .16 ? high * .8 : 0); // it rides over the hasso
    for (let t = 0; t < turns; t++) {
      const x = middle + (t - (turns - 1) / 2) * pitch, lean = pitch * .35; // each turn a little aslant, as the hand goes on winding
      ribbon(Array.from({length: SIDES + 1}, (_, i) => [x + lean * (i / SIDES - .5), seam * R + around * (i / SIDES - .5)]), cw / 2, over, CONTENT.cord);
    }
    // Its end is tucked under the turns, leaving a loop to pull.
    const tuck = seam * R - 11, x1 = middle + turns / 2 * pitch - 2;
    ribbon(Array.from({length: 13}, (_, i) => { const a = i / 12 * Math.PI; return [x1 + loop * Math.sin(a) ** .6, tuck - 3.6 * Math.cos(a) + 1.2 * Math.sin(2 * a)]; }), 1.5, thick * .8, CONTENT.cord);
    // The title slip, near the cover's upper end and just behind the hasso.
    const {from, long, wide: sw, thick: st, behind} = SCROLL.slip, slip = seam * R - wide / 2 - behind - sw / 2;
    ribbon(Array.from({length: 2}, (_, i) => [P0 + from + long * i, slip]), sw / 2, st, roll.cover === 'paper' ? CONTENT.clove : CONTENT.paper);
    // Either end: the rolled leaves, a little hollow, and the end of the rod, which widens outward.
    const {core, neck, flare, out} = SCROLL.rod;
    for (const [x, d] of [[P0, -1], [P1, 1]]) {
      const profile = [[0, null, CONTENT.edges], [-SCROLL.dished, core, CONTENT.edges], [1, neck, CONTENT.gold], [out * .55, neck + .4, CONTENT.gold], [out, flare, CONTENT.gold], [out + 1, flare - 1.2, CONTENT.gold], [out + 1.4, 0, CONTENT.gold]];
      for (let k = 0; k + 1 < profile.length; k++) {
        const [xa, ra] = profile[k], [xb, rb, ] = profile[k + 1], mat = k === 0 ? CONTENT.edges : CONTENT.gold, N = k === 0 ? SIDES : 16;
        const slope = Math.hypot(xb - xa, rb - (ra ?? R)) || 1, nx = -d * (rb - (ra ?? R)) / slope, nr = (xb - xa) / slope;
        const point = (px, r, a) => [[x + d * px, Y + Math.cos(a) * r, Z + Math.sin(a) * r], normalize([nx || 0, Math.cos(a) * nr, Math.sin(a) * nr]), k === 0 ? [r, a * R] : [px, a * r], k === 0 ? .8 : 1];
        for (let i = 0; i < N; i++) {
          const a = seam + (i + 1e-4) / N * TURN, b = seam + (i + 1 - 1e-4) / N * TURN;
          quad(point(xa, ra ?? at(a), a), point(xb, rb, a), point(xb, rb, b), point(xa, ra ?? at(b), b), mat);
        }
      }
    }
  });
}

/** A repeatable number in 0..1 for a pair of whole numbers. */
const chance = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** What lies in the tray: loose ryoshi, a sheet at a time, and papers folded into their wrapper. Neither stands over the tray's rim. */
export function drawPapers(v, part) {
  const quad = (a, b, c, d, mat) => { for (const p of [a, b, c, a, c, d]) v(p[0], p[1], p[2], mat, part, p[3]); };
  /**
   * One sheet, or a pile seen as one: hx by hz about its middle, turned by yaw, its top at height(u, w) over y (u, w: -1..1), `thick` deep. Its rim strays as
   * a torn edge does; its sides show the leaves. lead, lean: the edge that way (w = lead) runs aslant by so much of hz.
   * @param {{x: number, z: number, hx: number, hz: number, yaw?: number, y: number, thick: number, seed: number, stray?: number, height?: (u: number, w: number) => number, mat: number, sides?: number, lead?: number, lean?: number}} sheet
   */
  const sheet = ({x, z, hx, hz, yaw = 0, y, thick, seed, stray = .8, height = (_u, _w) => 0, mat, sides = CONTENT.edges, lead = 0, lean = 0}) => {
    const NX = 12, NZ = 10, c = Math.cos(yaw), s = Math.sin(yaw);
    const flat = (i, j) => {
      const u = 2 * i / NX - 1, w = 2 * j / NZ - 1;
      const lx = u * hx + (Math.abs(u) === 1 ? (chance(j + seed * 17, 3 + u) - .5) * 2 * stray : 0), lz = w * hz + (Math.abs(w) === 1 ? (chance(i + seed * 29, 9 + w) - .5) * 2 * stray : 0) + lean * u * hz * (1 + w * lead) / 2;
      return {u, w, lx, lz, px: x + lx * c + lz * s, pz: z - lx * s + lz * c};
    };
    const top = (i, j) => {
      const p = flat(i, j), e = .02, dx = (height(p.u + e, p.w) - height(p.u - e, p.w)) / (2 * e * hx), dz = (height(p.u, p.w + e) - height(p.u, p.w - e)) / (2 * e * hz);
      return [[p.px, y + thick + height(p.u, p.w), p.pz], normalize([-(dx * c + dz * s), 1, -(-dx * s + dz * c)]), [p.lx + seed * 61, p.lz + seed * 37], 1];
    };
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) quad(top(i, j), top(i + 1, j), top(i + 1, j + 1), top(i, j + 1), mat);
    const side = (i0, j0, i1, j1, nx, nz) => {
      const a = flat(i0, j0), b = flat(i1, j1), n = [nx * c + nz * s, 0, -nx * s + nz * c], up = (p, i) => y + thick + height(p.u, p.w) * i, along = nx ? 'lz' : 'lx';
      const corner = (p, i) => [[p.px, i ? up(p, 1) : y + height(p.u, p.w), p.pz], n, [i ? thick : 0, p[along] + seed * 53], i ? .85 : .5];
      quad(corner(a, 1), corner(b, 1), corner(b, 0), corner(a, 0), sides);
    };
    for (let i = 0; i < NX; i++) { side(i, 0, i + 1, 0, 0, -1); side(i, NZ, i + 1, NZ, 0, 1); }
    for (let j = 0; j < NZ; j++) { side(0, j, 0, j + 1, -1, 0); side(NX, j, NX, j + 1, 1, 0); }
  };
  const {x: TX, floor} = TRAY, deep = TRAY.top - floor;
  // A quire of ryoshi, dyed in turn, never quite squared up; the uppermost has lifted at a corner.
  const quire = {x: TX + 1, z: -107, hx: 91, hz: 89}, leaves = /** @type {['paper' | 'clove' | 'indigo', number][]} */ ([['paper', 8.2], ['clove', 2.4], ['paper', 6.4], ['indigo', 1.4], ['paper', 5], ['clove', 1.2], ['paper', .4]]);
  let y = floor;
  leaves.forEach(([mat, thick], i) => {
    const last = i === leaves.length - 1;
    sheet({...quire, x: quire.x + (chance(i, 1) - .5) * 8, z: quire.z + (chance(i, 2) - .5) * 7, yaw: (chance(i, 4) - .5) * .06, y, thick, seed: i + 1, mat: CONTENT[mat],
      height: last ? (u, w) => 9 * Math.max(0, (u + w) / 2 - .5) ** 2 / .5 : () => 0});
    y += thick;
  });
  // Papers in their wrapper: a soft slab, its two flaps folded aslant over one another, each lined with a dyed paper that shows along its edge; tied across.
  const pack = {x: TX - 2, z: 106, hx: 93, hz: 86, yaw: -.03}, body = deep - 5;
  const swell = (u, w) => -3.4 * Math.max(Math.abs(u) ** 9, Math.abs(w) ** 9) + 1.4 * (1 - u * u) * (1 - w * w);
  sheet({...pack, y: floor, thick: body, seed: 11, stray: .3, mat: CONTENT.paper, sides: CONTENT.paper, height: swell});
  const flap = (lead, reach, lean, over, seed, lining) => { // lead: which way its free edge looks; reach: how far past the middle that is
    const half = (1 + reach) / 2 + (lining ? .025 : 0), w0 = lead * (half - 1);
    sheet({...pack, x: pack.x + Math.sin(pack.yaw) * w0 * pack.hz, z: pack.z + Math.cos(pack.yaw) * w0 * pack.hz, hx: pack.hx - .6, hz: half * pack.hz, y: floor + body, thick: over, seed, stray: .25,
      lead, lean, mat: lining ? CONTENT.clove : CONTENT.paper, sides: lining ? CONTENT.clove : CONTENT.paper, height: (u, w) => swell(u, w0 + w * half)});
  };
  flap(1, .3, -.12, .35, 12, true); flap(1, .3, -.12, .8, 13, false);
  flap(-1, .12, .2, 1.15, 14, true); flap(-1, .12, .2, 1.7, 15, false);
  // The cord across it: two strands laid together, tied once over the middle.
  const R = 1.3, lies = (x, z) => { const u = (x - pack.x) / pack.hx, w = (z - pack.z) / pack.hz; return floor + body + 1.7 + swell(u, Math.max(-1, Math.min(1, w))) + R * .8; };
  const strand = (points, wave) => {
    for (let i = 0; i + 1 < points.length; i++) {
      const [ax, az] = points[Math.max(i - 1, 0)], [bx, bz] = points[Math.min(i + 2, points.length - 1)], d = Math.hypot(bx - ax, bz - az) || 1, tx = (bz - az) / d, tz = -(bx - ax) / d;
      const p = (k, a) => { const [x, z] = points[k], off = wave * Math.sin(k * 2.1); return [[x + tx * (off + R * Math.sin(a)), lies(x, z) + R * Math.cos(a), z + tz * (off + R * Math.sin(a))], [tx * Math.sin(a), Math.cos(a), tz * Math.sin(a)], [k * 3, a], 1]; };
      for (let k = -2; k < 2; k++) quad(p(i, k * Math.PI / 4), p(i, (k + 1) * Math.PI / 4), p(i + 1, (k + 1) * Math.PI / 4), p(i + 1, k * Math.PI / 4), CONTENT.cord);
    }
  };
  const at = pack.x + 6, line = (a, b, n, bend = 0) => Array.from({length: n + 1}, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t + bend * Math.sin(Math.PI * t), a[1] + (b[1] - a[1]) * t]; });
  for (const off of [-1.5, 1.5]) strand(line([at + off, pack.z - pack.hz - 1], [at + off, pack.z + pack.hz + 1], 26), .5 * Math.sign(off));
  const knot = pack.z - 6;
  for (const side of [-1, 1]) strand(line([at + side * 3, knot - side], [at + side * 21, knot + 9 + side * 3], 7, side * 2), 0);
  for (const off of [-1.3, 0, 1.3]) strand(line([at - 4.5, knot + off * 1.6 - .8], [at + 4.5, knot + off * 1.6 + .8], 3), 0);
}
