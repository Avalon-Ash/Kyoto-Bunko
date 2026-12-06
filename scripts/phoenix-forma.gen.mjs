// Writes the phoenix .forma. The bird is an elevation picture in the Japanese manner (a long-tailed bird as on sword fittings):
// small head, slender S neck, slim body, wings of separate pointed flight feathers under a covert, long tail plumes in one sweep.
// Picture plane: X across (the bird faces -X), Z up; Y is depth (negative toward the viewer) and only orders the layers.
import {writeFileSync} from 'node:fs';
const f = v => +v.toFixed(2);
const UNIT = [[1, 0], [.707, .707], [0, 1], [-.707, .707], [-1, 0], [-.707, -.707], [0, -1], [.707, -.707]];
const ring = (cx, cy, rx, ry) => '[' + UNIT.map(([a, b]) => `(${f(cx + a * rx)},${f(cy + b * ry)})`).join(', ') + ']';
const loft = rows => 'loft([\n' + rows.map(([z, ...r]) => `  (${f(z)}, ${ring(...r)})`).join(',\n') + '\n], segs=8)';
const out = [];
const piece = (mat, name, expr) => out.push(`# mesh ${mat}\n${name} = ${expr}\n`);
/** A flat plate drawn in the picture plane, t thick each way, at depth y. */
const plate = (pts, y, t = .35) => `extrude2d([${pts.map(([x, z]) => `(${f(x)},${f(z)})`).join(', ')}], ${-t}, ${t}) | rot(90,0,0) | move(0,${f(y)},0)`;
const rad = d => d * Math.PI / 180;
/** A feather: a pointed leaf from root, `len` long toward `deg` (0 = +X, 90 = up), `w` wide at its belly. */
function feather([rx, rz], deg, len, w) {
  const d = [Math.cos(rad(deg)), Math.sin(rad(deg))], n = [-d[1], d[0]];
  const at = (along, side) => [rx + d[0] * len * along + n[0] * w * side, rz + d[1] * len * along + n[1] * w * side];
  return [at(0, -.22), at(.5, -.5), at(.84, -.3), at(1, 0), at(.84, .3), at(.5, .5), at(0, .22)];
}

out.push(`# Kinkaku ridge ornament: the phoenix as an elevation picture in the Japanese manner. It faces -X; Z is height above the ridge;
# Y only orders the layers (negative is nearer the viewer). Each mesh annotation names an existing plate finish.
# Written by scripts/phoenix-forma.gen.mjs; edit that, not the numbers here.
`);
piece('kirigin', 'slab', 'box(15,7,1.4,z0=0)');
piece('kirigin', 'plinth', 'box(11.5,5.6,6.6,z0=1.4) | bevel(vertical,0.6)');
const PLINTH_TOP = 8;
// Legs: thin, a stride apart, the near one forward.
piece('hyomonGold', 'nearLeg', `tube([(-2.2,-0.8,${PLINTH_TOP}),(-1.6,-0.8,14.5),(0.2,-0.8,23.6)], r=0.6)`);
piece('hyomonGold', 'farLeg', `tube([(1.8,0.8,${PLINTH_TOP}),(1.6,0.8,14),(2.2,0.8,23.3)], r=0.6)`);
// Body: a slim teardrop, breast up and forward, tapering back and down to the root of the tail.
piece('hyomonGold', 'body', 'revolve([(0,-7.2),(2.5,-5),(3.5,-1.5),(3.1,2),(1.9,5),(0.6,7.6)],segs=10) | scale(1,0.6,1) | rot(0,140,0) | move(0.6,0,26.6)');
// Neck: slender, in an S from the breast to the head.
piece('hyomonGold', 'neck', 'tube([(-3.4,0,30.6),(-5.6,0,34.4),(-5.8,0,38.6),(-4.4,0,42.4),(-4.8,0,45.4)], r=1.15) | scale(1,0.7,1)');
piece('hyomonGold', 'head', 'revolve([(0,-2.6),(1.5,-1.5),(1.9,0.3),(1.3,1.9),(0,2.6)],segs=8) | scale(1,0.7,1) | rot(0,-100,0) | move(-5.6,0,46.6)');
piece('kirikane', 'bill', 'cone(0.75,0.08,4.4) | scale(1,0.7,1) | rot(0,-103,0) | move(-9.6,0,46.1)');
piece('lacquer', 'eye', 'revolve([(0.35,-0.5),(0.6,0),(0.35,0.5)],segs=8) | scale(1,0.6,1) | move(-6.3,-1.25,47)');
// Crest: three slim plumes swept back from the crown.
[[38, 6.4], [20, 7.4], [2, 6.2]].forEach(([deg, len], i) => piece('kirikane', `crest${i}`, plate(feather([-4.6, 47.6 - i * .5], deg, len, 1.1), -.3 + i * .3)));
// Wings: flight feathers fanned from the shoulder, the longest at the leading edge, and a covert laid over their roots.
const FLIGHT_WIDTH = 2.5, COVERT_REACH = .5, COVERT_WIDTH = 6.6, COVERT_BACK = 1.2, COVERT_LIFT = .5;
function wing(name, root, y, from, to, lens, step, covert) {
  lens.forEach((len, i) => piece('hyomonGold', `${name}Flight${i}`,
    plate(feather(root, from + (to - from) * i / (lens.length - 1), len, FLIGHT_WIDTH), y + i * step)));
  if (!covert) return;
  const mid = from + (to - from) * .3;
  piece('kirikane', `${name}Covert`, plate(feather([root[0] - Math.cos(rad(mid)) * COVERT_BACK, root[1] - Math.sin(rad(mid)) * COVERT_BACK],
    mid, lens[0] * COVERT_REACH, COVERT_WIDTH), y - COVERT_LIFT));
}
// Both wings spring from one shoulder on the back; WING_GROW is the wing against the body (longest feather 25 = 1.7 body lengths).
const SHOULDER = [-.1, 30.2], WING_GROW = 25 / 19;
// name, shoulder, depth, first and last feather's direction (degrees), feather lengths, depth step per feather, covert
wing('near', SHOULDER, -1.8, 78, 14, [19, 18, 16.4, 14.4, 12.2, 10, 8].map(l => l * WING_GROW), -.07, true);
wing('far', SHOULDER, 1.5, 112, 158, [17, 15.6, 13.8, 11.8, 9.8].map(l => l * WING_GROW), .07, false);
// Tail: five long plumes from the rump in one sweep up and back, each an S, tapering to a point; the upper ones longest.
const TAIL_ROOT = [5.2, 22.4];
const TAIL = [[7, 58, 1.3], [12.5, 56, 1.25], [17.5, 52.5, 1.2], [21.5, 47.5, 1.1], [24.5, 41, 1]]; // tip x, tip z, half width
const RIBBON_THICK = .35, RIBBON_SWAY = 2.2, RIBBON_STEPS = 10;
TAIL.forEach(([x1, z1, half0], i) => {
  const [x0, z0] = TAIL_ROOT, rows = [], lean = (x1 - x0) / (z1 - z0);
  for (let k = 0; k <= RIBBON_STEPS; k++) {
    const t = k / RIBBON_STEPS;
    const cx = x0 + (x1 - x0) * t ** 1.15 + RIBBON_SWAY * Math.sin(2 * Math.PI * t) * (.4 + .6 * t);
    const half = half0 * Math.hypot(1, lean) * (k === RIBBON_STEPS ? .08 : Math.sin(Math.PI * (.12 + .88 * t) ** .7) * .75 + .25);
    rows.push([z0 + (z1 - z0) * t, cx, 1.1 + i * .22, half, RIBBON_THICK]);
  }
  piece(i % 2 ? 'kirikane' : 'hyomonGold', `tail${i}`, loft(rows));
});
const names = out.slice(1).map(s => s.match(/\n(\w+) = /)[1]);
out.push(`# Full assembly for the standalone Forma preview.\nphoenix = ${names[0]}\n` + names.slice(1).map(n => `  | add(${n})`).join('\n') + '\n');
// Usage: node scripts/phoenix-forma.gen.mjs [out.forma], then node scripts/build-plate-models.mjs (ADR 0031).
writeFileSync(process.argv[2] ?? new URL('../src/studies/toji/plate/models/phoenix.forma', import.meta.url), out.join('\n'));
