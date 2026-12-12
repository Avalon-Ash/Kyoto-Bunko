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
const PLINTH_TOP = 8;
piece('kirikane', 'slab', 'box(15,7,1.4,z0=0)');
piece('hyomonGold', 'plinth', 'box(11.5,5.6,5.6,z0=1.4) | bevel(vertical,0.6)');
piece('kirikane', 'cap', 'box(13,6.4,1,z0=7)');
// Short bent hocks and toes folded over the cap.
for (const [side, x, y] of /** @type {const} */ ([['near', -2.4, -1], ['far', 2, 1]])) {
  piece('hyomonGold', side+'Leg', loft([
    [PLINTH_TOP, x, y, 1, .85], [12, x+1.4, y, .67, .65], [13, x+1.5, y, .87, .76],
    [16, x+.3, y, 1.2, 1], [20, x, y, 1.75, 1.4],
  ]));
  piece('kirikane', side+'Foot', `tube([(${x-3},${y},7.7),(${x-2.5},${y},8.4),(${x},${y},8.4),(${x+1.5},${y},8)], r=0.52)`);
}
// One continuous loft from belly to crown. Offset the head clear of the far wing.
piece('hyomonGold', 'bird', loft([
  [15.6, .6, 0, 1.8, 1.3], [16.6, .5, 0, 4, 2.5], [19, .6, 0, 6.4, 3.4],
  [22, .3, 0, 7.9, 4], [25, -.8, 0, 7.6, 3.8], [28, -3, 0, 5.9, 3.1],
  [31, -5.9, 0, 3.6, 2.5], [34, -7.6, 0, 2.2, 1.9], [37, -7.8, 0, 1.8, 1.5],
  [40, -7, 0, 1.8, 1.5], [42, -7.6, 0, 2.5, 1.9], [44, -8.5, 0, 3.4, 2.35],
  [45.7, -8.2, 0, 2.9, 2], [47, -8, 0, 1.4, 1.2], [47.4, -8, 0, .4, .4],
]));
piece('kirikane', 'bill', 'cone(1.12,0.08,5.6) | scale(1,0.7,1) | rot(0,-100,0) | move(-13,0,43.6)');
piece('lacquer', 'eye', 'revolve([(0.35,-0.65),(0.72,0),(0.35,0.65)],segs=10) | scale(1,0.75,1) | move(-9.4,-2.1,44.8)');
[[38, 7], [18, 8.5], [0, 6.5]].forEach(([deg, len], i) =>
  piece('kirikane', 'crest'+i, plate(feather([-7.3, 46.4-i*.8], deg, len, 1.35), -.2+i*.2)));
// Fan the two wings away from the neck. Each quill bows from the shoulder to its tip.
function flight(name, root, tips, depth, width, metal) {
  tips.forEach(([x, z, bow], i) => {
    const rows = [0, .22, .48, .72, .9, 1].map(t => [
      root[1]+(z-root[1])*t, root[0]+(x-root[0])*t+bow*Math.sin(Math.PI*t),
      depth + Math.sign(depth)*i*.23, width*(.06 + Math.sin(Math.PI*(.18+.82*t))), .46-.29*t,
    ]);
    piece(metal, name+i, loft(rows));
  });
}
flight('far', [-4,25], [[-16,37,1],[-18,34,1],[-18,31,.6],[-16,28,.4]], 2, 2.25, 'hyomonGold');
flight('near', [-1,24], [[5,51,-1.6],[10,49,-1.7],[14,46,-1.6],[17,42,-1.4],[18,38,-1],[17,34,-.7]], -3, 2.55, 'hyomonGold');
flight('covert', [-2,23], [[3,37,-1.3],[7,35,-1],[10,32,-.6],[12,29,-.4]], -4, 2.4, 'kirikane');
const TAIL_ROOT = [5, 19];
const TAIL = [[16, 57, 1.85], [22, 55, 1.8], [28, 51, 1.7], [32, 45, 1.6], [34, 38, 1.4]];
const RIBBON_THICK = .35, RIBBON_SWAY = 3.3, RIBBON_STEPS = 10;
TAIL.forEach(([x1, z1, half0], i) => {
  const [x0, z0] = TAIL_ROOT, rows = [], lean = (x1 - x0) / (z1 - z0);
  for (let k = 0; k <= RIBBON_STEPS; k++) {
    const t = k / RIBBON_STEPS;
    const cx = x0 + (x1 - x0) * t ** .72 + RIBBON_SWAY * Math.sin(2 * Math.PI * t) * (.4 + .6 * t);
    const half = half0 * Math.hypot(1, lean) * (k === RIBBON_STEPS ? .08 : Math.sin(Math.PI * (.12 + .88 * t) ** .7) * .75 + .25);
    rows.push([z0 + (z1 - z0) * t, cx, 1.1 + i * .22, half, RIBBON_THICK]);
  }
  piece(i % 2 ? 'kirikane' : 'hyomonGold', `tail${i}`, loft(rows));
});
// Join the plumes first for the preview. Union in drawing order leaves an open edge in Forma 0.4.2.
const names = out.slice(1).map(s => s.match(/\n(\w+) = /)[1]);
out.push(`# Full assembly for the standalone Forma preview.\nphoenix = ${names[0]}\n` + names.slice(1).sort((a, b) => b.localeCompare(a, 'en')).map(n => `  | add(${n})`).join('\n') + '\n');
// Usage: node scripts/phoenix-forma.gen.mjs [out.forma], then node scripts/build-plate-models.mjs (ADR 0031).
writeFileSync(process.argv[2] ?? new URL('../src/studies/toji/plate/models/phoenix.forma', import.meta.url), out.join('\n'));
