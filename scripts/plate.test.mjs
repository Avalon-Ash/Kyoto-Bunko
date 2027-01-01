// Behaviour tests for the plate (ADR 0014): what the code does, which should not change when the scope or a plan's numbers move.
// Scope fences and range fences are in scripts/plate-fences.test.mjs; helpers both files use are in scripts/lib/plate-test-helpers.mjs.
import test from 'node:test';
import {dohaWards, nineWards, GROUND_SHARE} from './lib/plate-test-helpers.mjs';
import assert from 'node:assert/strict';
import {stepSpring, stepDamped, settled} from '../src/studies/toji/plate/spring.js';
import {PLATES, hasPlate, preparePlate, createLife, partAt, MAX_PARTS, LAYERS, DWELL_MS, STAND_REST} from '../src/studies/toji/plate/parts.js';
import {KIND, MAT, PLATE, footAt, stream, shell, steppingStones} from '../src/studies/toji/plate/vocab.js';
import {densityFromMask, bakeSoftField} from '../src/studies/toji/plate/bake.js';
import {buildBox, BOX_VERTEX, MIDDLE_ROLL, PART, ROLLS, ROLL_OUTLINE} from '../src/studies/toji/plate/box.js';
import {CONTENT} from '../src/studies/toji/plate/contents.js';
import {similar} from './plate-doha-similar.mjs';
import {EYE, TARGET} from '../src/studies/toji/plate/camera.js';
import {bankGeom, tongueGeom, JITTER} from '../src/studies/toji/plate/doha.js';
import {lookOf, FINE} from '../src/studies/toji/plate/mat.js';
import {relief, reliefBird} from '../src/studies/toji/plate/reliefs.js';
import {setSeason, loadSeason, wardSeason} from '../src/studies/toji/plate/season.js';
import {SEASONS} from '../src/data/events/seasons.ts';

/** Every ward's plate, then every seasonal one; the season is set while its plate is in hand. */
async function* seasonalPlates() {
  for (const [ward, build] of Object.entries(PLATES)) for (const season of [null, ...SEASONS]) {
    setSeason(season); await loadSeason();
    if (season && !wardSeason(ward)) continue; // the ward's own plate again
    try { yield /** @type {[string, typeof build]} */ ([ward, build]); } finally { setSeason(null); }
  }
}
const p3bWards = ['W_KITA', 'W_UKYO', 'W_NISHIKYO', 'W_SAKYO', 'W_KAMIGYO', 'W_SHIMOGYO', 'W_NAKAGYO', 'W_YAMASHINA'];
const inside = ([x, z], polygon) => {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [a, b] = polygon[i], [c, d] = polygon[j];
    if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) hit = !hit;
  }
  return hit;
};

/** rock-<name>[-s] belongs to the group <name> (or to its other rock): laid against it on purpose, so the two may touch. */
// A crag may also stand against something its name does not say (docs/plans/2026-11-16-doha.md §11.3: a rock lies against what it leans on; the rock is not moved off it to pass a test).
const LEANS_ON = {'rock-torii-foot': ['pine-a'], 'rock-fox-seat': ['kitsune', 'pine-b']};
// The six halls of the Ninomaru palace really join corner to corner in a staggered row.
const ONE_PALACE = /^ninomaru-\d$/;
const belongsTo = (a, b) => ONE_PALACE.test(a) && ONE_PALACE.test(b) || [[a, b], [b, a]].some(([r, g]) => /^rock-/.test(r) && (r.startsWith(`rock-${g}`) || LEANS_ON[r]?.includes(g) || (/^rock-/.test(g) && r.replace(/-s$/, '') === g.replace(/-s$/, ''))));
/** Wards with no rock: Arashiyama is water between two shores (docs/plans/2026-12-31-ward-compositions.md). */
const ROCKLESS = new Set(['W_UKYO', 'W_KAMIGYO', 'W_HIGASHIYAMA', 'W_KITA', 'W_SHIMOGYO', 'W_YAMASHINA']);
/** Pieces of one scene lie one over another on purpose and rise together (docs/adr/0070); that none comes up through another is its own test. */
const sceneOf = parts => { const of = new Map(parts.map(p => [p.group, p.scene])); return (a, b) => Boolean(of.get(a)) && of.get(a) === of.get(b); };
/** What stands on the lid, and so needs room: not the ground, mist, what drifts on the water, sprinkled mountains or a flush inlay (fallen leaves, steps). */
const stands = p => p.layer > 0 && ![KIND.mist, KIND.still, KIND.drift].includes(p.kind) && !p.relief?.powder;
const COLUMN = 3; // plate units either side of x that count as at it: a cell of the picture's mask (reliefs.js, CELL)
/** What of a part lies at x: its foot there, and how far above that its picture begins and ends. */
const column = (p, x) => {
  const zs = p.fills.flatMap(f => f.d.filter(([px]) => Math.abs(px - x) <= COLUMN).map(([, z]) => z)), foot = footAt(p, x);
  return zs.length ? {foot, near: Math.max(0, foot - Math.max(...zs)), far: foot - Math.min(...zs)} : null;
};
/** @param {number[][]} one @param {number[][]} other */
const crosses = ([a, b], [c, d]) => {
  const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, c) * side(a, b, d) < -1e-6 && side(c, d, a) * side(c, d, b) < -1e-6;
};
test('P3b compositions keep their margins', () => {
  for (const ward of p3bWards.filter(hasPlate)) {
    const {parts} = preparePlate(PLATES[ward]());
    for (const p of parts) {
      // Flat ground can extend past the picture by this composition test's bleed allowance.
      const bleed = p.layer === 0 ? {x: 12, z: 2} : {x: 0, z: 0};
      for (const shape of [...p.fills, ...p.lines]) for (const [x, z] of shape.d) {
        assert.ok(Math.abs(x) <= PLATE.halfW + bleed.x && Math.abs(z) <= PLATE.halfH + bleed.z, `${ward}: ${p.id} stays within the picture`);
      }
    }
    const groups = new Map();
    for (const p of parts.filter(p => stands(p) && !/grass|reeds/.test(p.id))) { // undergrowth may grow close, as long as it does not touch
      const key = p.attach ?? p.group, a = groups.get(key), b = p.bounds;
      groups.set(key, a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : b);
    }
    const entries = [...groups], oneScene = sceneOf(parts);
    for (let i = 0; i < entries.length; i++) for (let j = i + 1; j < entries.length; j++) {
      const [a, A] = entries[i], [b, B] = entries[j];
      // A rock that belongs to something (rock-west-pine at the west pine, its small companion rock-west-pine-s) is laid against it: they touch.
      if (belongsTo(a, b) || oneScene(a, b)) continue;
      assert.ok(Math.max(B[0] - A[2], A[0] - B[2], B[1] - A[3], A[1] - B[3]) >= 12,
        `${ward}: ${a} and ${b} need breathing room`);
    }
  }
});

test('P3b ground fields reserve about a third of the lid and all eight wards are registered', () => {
  for (const ward of p3bWards) {
    assert.ok(hasPlate(ward), `${ward} has its own plate`);
    const parts = PLATES[ward](), fills = parts.flatMap(p => p.fills.map(f => f.d));
    const mist = parts.filter(p => p.kind === KIND.mist).length;
    // doha pilot wards (docs/plans/2026-11-16-doha.md): a rock is one crag cluster (a large crag, a small one, pebbles), three or four to a ward; the rest of the lid is bare nashiji by doha.js's own fence.
    const rocks = parts.filter(p => p.kind === KIND.rock && !(p.id === 'ishigaki')).length, doha = dohaWards.has(ward);
    assert.ok(mist >= 2 && mist <= 4, `${ward} has two to four mist bands`);
    assert.ok(doha && !nineWards.has(ward) ? rocks >= 3 && rocks <= 20 : ROCKLESS.has(ward) ? rocks === 0 : rocks >= 1 && rocks <= 3, `${ward} has ${doha && !nineWards.has(ward) ? 'three to twenty' : ROCKLESS.has(ward) ? 'no' : 'one to three'} rocks`);
    // Sample the source silhouettes, not shadows or material brightness. Thin line work is not a ground field.
    let bare = 0, total = 0;
    const step = 8;
    for (let x = -PLATE.halfW + step / 2; x < PLATE.halfW; x += step) {
      for (let z = -PLATE.halfH + step / 2; z < PLATE.halfH; z += step) {
        total++;
        if (!fills.some(p => inside([x, z], p))) bare++;
      }
    }
    if (doha) { assert.ok(bare / total >= (GROUND_SHARE[ward]?.bare ?? 35) / 100 && bare / total <= .75, `${ward} keeps its bare ground (${(100 * bare / total).toFixed(1)}%)`); continue; }
    assert.ok(bare / total >= .26 && bare / total <= .46, `${ward} reserves ${(100 * bare / total).toFixed(1)}% of its source picture`);
  }
});

test('a critically damped spring settles without overshoot at any frame rate', () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 10]) {
    const s = {x: 0, v: 0}; let peak = 0;
    for (let t = 0; t < 3; t += dt) { stepSpring(s, 1, 6, dt); peak = Math.max(peak, s.x); }
    assert.ok(peak <= 1 + 1e-9, `no overshoot at dt ${dt}`);
    assert.ok(settled(s, 1, 1e-3), `settled at dt ${dt}`);
  }
  const a = {x: 0, v: 0}, b = {x: 0, v: 0};
  stepSpring(a, 1, 6, .2); stepSpring(b, 1, 6, .1); stepSpring(b, 1, 6, .1);
  assert.ok(Math.abs(a.x - b.x) < 1e-9, 'one long step equals two short ones');
  assert.deepEqual(stepSpring({x: .3, v: 2}, 1, 6, 0), {x: .3, v: 2}, 'a zero step changes nothing');
});

test('an underdamped spring rings down and stays finite on a slow frame', () => {
  const s = {x: 0, v: 3};
  let crossed = false;
  for (let i = 0; i < 400; i++) { stepDamped(s, 0, 5.5, .3, .05); if (s.x < 0) crossed = true; assert.ok(Number.isFinite(s.x)); }
  assert.ok(crossed, 'it swings past rest');
  assert.ok(settled(s, 0, 1e-3));
});

test('every redrawn ward is a valid plate', () => {
  assert.equal(hasPlate('W_MINAMI'), true);
  assert.equal(hasPlate('toString'), false);
  for (const [ward, build] of Object.entries(PLATES)) {
    const {parts, errors} = preparePlate(build());
    assert.deepEqual(errors, [], ward);
    assert.ok(parts.length < MAX_PARTS, `${ward} fits the shader's part table`);
    const mats = new Set(Object.values(MAT));
    for (const p of parts) {
      assert.ok(mats.has(p.mat), `${p.id} uses a registered material`);
      assert.ok(p.layer >= 0 && p.layer < LAYERS);
      assert.ok(p.bounds[0] >= -PLATE.halfW - 20 && p.bounds[2] <= PLATE.halfW + 20, `${p.id} lies on the lid`);
      // A part hinges on its foot line: nothing of it may hang below, or it would sink into the lid as it stands.
      if (p.hinge) assert.ok(p.bounds[3] <= p.foot + 1e-6, `${p.id} stands on or above its foot`);
      if (p.layer === 0) assert.equal(p.hinge, 0, `${p.id}: the ground does not stand`);
    }
    assert.equal(parts.filter(p => p.kind === KIND.bird).length, 2, `${ward} has one uguisu with two perches`);
    // Solids that are not one thing keep apart in the picture. A part lying asleep covers the lid behind its foot;
    // if another solid's foot stood inside that patch, one would pass through the other whenever only one is awake.
    const solids = new Map();
    for (const p of parts) {
      if (!stands(p)) continue;
      const key = p.attach ?? p.group, b = solids.get(key);
      solids.set(key, b ? [Math.min(b[0], p.bounds[0]), Math.min(b[1], p.bounds[1]), Math.max(b[2], p.bounds[2]), Math.max(b[3], p.bounds[3])] : [...p.bounds]);
    }
    const list = [...solids], oneScene = sceneOf(parts);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const [a, A] = list[i], [b, B] = list[j];
      if (belongsTo(a, b) || oneScene(a, b)) continue;
      assert.ok(A[2] < B[0] || B[2] < A[0] || A[3] < B[1] || B[3] < A[1], `${ward}: ${a} and ${b} overlap in the picture`);
    }
    assert.deepEqual(build(), build(), `${ward} bakes the same every time`);
  }
});

test('what lies over what in a scene rises with it: no piece comes up through another, and none stands higher than the pagoda', () => {
  let pairs = 0;
  for (const [ward, build] of Object.entries(PLATES)) {
    const {parts} = preparePlate(build());
    for (const p of parts) assert.ok((p.foot - p.bounds[1]) * Math.sin(p.hinge) <= 273, `${ward}: ${p.id} stands over the box`);
    const standing = parts.filter(p => p.scene && stands(p)), scenes = new Map(standing.map(p => [p.scene, standing.filter(q => q.scene === p.scene)]));
    for (const members of scenes.values()) for (const [i, a] of members.entries()) for (const b of members.slice(i + 1)) {
      const [front, back] = footAt(a, a.centre[0]) > footAt(b, b.centre[0]) ? [a, b] : [b, a];
      for (let x = Math.max(a.bounds[0], b.bounds[0]) + 2; x < Math.min(a.bounds[2], b.bounds[2]); x += 4) {
        const f = column(front, x), k = column(back, x);
        if (!f || !k) continue;
        pairs++;
        for (let stand = STAND_REST; stand <= 1.0801; stand += .047) {
          // From the side each is a line leaning back from its foot; where the back one's crosses the front one's, both must be there for them to touch.
          const [A, B] = [f, k].map(({foot, near, far}, n) => { const turn = [front, back][n].hinge * stand; return [near, far].map(s => [foot - s * Math.cos(turn), s * Math.sin(turn)]); });
          assert.ok(!crosses(A, B), `${ward}: ${back.id} goes through ${front.id} at x ${x.toFixed(0)}, ${stand.toFixed(2)} of the way up`);
        }
      }
    }
  }
  assert.ok(pairs > 20, 'and there is such a scene');
});

test('what drifts goes down the water: a leaf sinks at the end of its course before it is back at the start, a boat only goes to and fro', () => {
  const {parts} = preparePlate(PLATES.W_UKYO()), life = createLife(parts), drifting = parts.filter(p => p.kind === KIND.drift);
  assert.ok(drifting.some(p => p.flow.sinks) && drifting.some(p => !p.flow.sinks));
  const last = new Map(); let returned = 0;
  for (let t = 0; t < 160; t += .1) {
    const {a, b} = life.update(.1, {time: t * 1000, light: null, presence: 0, still: false, lift: 1});
    for (const p of drifting) {
      const at = [b[p.index * 4], b[p.index * 4 + 1]], was = last.get(p.id), step = was ? Math.hypot(at[0] - was[0], at[1] - was[1]) : 0, course = Math.hypot(...p.flow.to);
      assert.ok(Math.hypot(...at) <= course / 2 + 1e-6, `${p.id} keeps to its course`);
      if (step > course / 2) { returned++; assert.ok(p.flow.sinks && a[p.index * 4 + 2] < .25, `${p.id} starts again out of sight (${a[p.index * 4 + 2].toFixed(2)})`); }
      else assert.ok(step < 1.5, `${p.id} drifts, it does not jump (${step.toFixed(2)})`);
      assert.equal(a[p.index * 4 + 1] > 0 && p.hinge > 0, false, `${p.id} lies on the water`);
      last.set(p.id, at);
    }
  }
  assert.ok(returned >= 4, 'each leaf has come round');
});

test('preparePlate reports broken plates instead of baking them', () => {
  const part = {id: 'a', kind: KIND.tier, group: 'a', order: 0, layer: 2, mat: MAT.gold, reach: 1, thick: 5, bias: 0, anchor: [0, 0], fills: [{d: [[0, 0], [1, 0], [1, 1]], soft: 0, crisp: 1}], lines: []};
  assert.deepEqual(preparePlate([part]).errors, []);
  assert.match(preparePlate([part, part]).errors.join(), /duplicate id/);
  assert.match(preparePlate([{...part, layer: 0}]).errors.join(), /ground layer/);
  assert.match(preparePlate([{...part, fills: []}]).errors.join(), /empty/);
  assert.match(preparePlate([{...part, attach: 'nobody'}]).errors.join(), /unknown group/);
  assert.match(preparePlate([{...part, fills: [{d: [[0, 0], [NaN, 0], [1, 1]], soft: 0, crisp: 1}]}]).errors.join(), /bad point/);
});

test('picking takes the topmost layer and ignores points off the plate', () => {
  const w = 4, h = 2, maps = [new Uint8Array(8).fill(1), new Uint8Array(8), new Uint8Array(8), new Uint8Array(8)];
  maps[2][0] = 7;
  assert.equal(partAt(maps, w, h, -PLATE.halfW + 1, -PLATE.halfH + 1), 7);
  assert.equal(partAt(maps, w, h, PLATE.halfW - 1, PLATE.halfH - 1), 1);
  assert.equal(partAt(maps, w, h, PLATE.halfW + 5, 0), 0);
});

const plate = () => preparePlate(PLATES.W_MINAMI()).parts;
const run = (life, seconds, input, from = 0) => { let out; for (let t = 0; t < seconds; t += 1 / 60) out = life.update(1 / 60, {time: from + t * 1000, presence: 1, still: false, lift: 1, ...input}); return out; };

test('parts lie low when no one is there and stand when the light comes', () => {
  const parts = plate(), life = createLife(parts);
  const roof = parts.find(p => p.id === 'pagoda-0'), far = parts.find(p => p.id === 'pine-a');
  const asleep = run(life, 3, {light: null, presence: 0});
  assert.ok(Math.abs(asleep.a[roof.index * 4 + 1] - STAND_REST) < .02, 'at rest the pagoda keeps only its resting lean');
  const dim = asleep.a[roof.index * 4 + 2];   // update() reuses its arrays
  const awake = run(life, 3, {light: roof.centre}, 3000);
  assert.ok(awake.a[roof.index * 4 + 1] > .85, 'the pagoda stands under the light');
  assert.ok(awake.a[far.index * 4 + 1] < .4, 'a pine far from the light stays low');
  assert.ok(awake.a[roof.index * 4 + 2] > dim + .3, 'and its gold wakes');
  const after = run(life, 4, {light: null, presence: 0}, 6000);
  assert.ok(Math.abs(after.a[roof.index * 4 + 1] - STAND_REST) < .03, 'it sinks back when the light leaves');
});

test('a tower wakes from the ground up', () => {
  const parts = plate(), life = createLife(parts);
  const low = parts.find(p => p.id === 'pagoda-0'), high = parts.find(p => p.id === 'pagoda-4');
  const out = run(life, .35, {light: [176, 40]});
  assert.ok(out.a[low.index * 4 + 1] > out.a[high.index * 4 + 1] + .02, 'the lowest storey leads the highest');
});

test('a flat lid and reduced motion', () => {
  const parts = plate(), life = createLife(parts), roof = parts.find(p => p.id === 'pagoda-0'), leaf = parts.find(p => p.id === 'pine-a');
  const flat = run(life, 3, {light: roof.centre, lift: .025});
  assert.ok(flat.a[roof.index * 4 + 1] < .01, 'with the relief turned off nothing stands');
  const still = createLife(parts);
  const a = still.update(1 / 60, {time: 0, light: leaf.centre, presence: 1, still: true, lift: 1});
  const first = Array.from(a.a), firstB = Array.from(a.b);
  const b = still.update(1 / 60, {time: 5000, light: leaf.centre, presence: 1, still: true, lift: 1});
  assert.equal(b.a[leaf.index * 4], 0, 'no sway');
  for (const p of parts) {
    assert.equal(b.a[p.index * 4 + 1], 0, `${p.id} does not stand`);
    assert.equal(b.b[p.index * 4 + 2], 0, `${p.id} does not float`);
  }
  assert.ok(b.a[leaf.index * 4 + 2] > first[roof.index * 4 + 2], 'the part under the light still wakes more than one far from it');
  assert.deepEqual(Array.from(b.b), firstB, 'nothing travels');
});

test('dwelling on a part makes it answer once; the bird changes perch', () => {
  const parts = plate(), life = createLife(parts);
  const hall = parts.find(p => p.id === 'kondo');
  const maps = Array.from({length: LAYERS}, () => new Uint8Array(1)); maps[2][0] = hall.index;
  const input = {light: hall.centre, maps, mapW: 1, mapH: 1};
  let out = run(life, (DWELL_MS - 100) / 1000, input);
  assert.equal(out.a[hall.index * 4 + 3], 0, 'not yet');
  out = run(life, .3, input, DWELL_MS - 100);
  assert.ok(out.a[hall.index * 4 + 3] > .5, 'the hall glows');
  out = run(life, 6, input, DWELL_MS + 200);
  assert.ok(out.a[hall.index * 4 + 3] < .05, 'and the light fades; resting there does not ask again');

  const birds = parts.filter(p => p.kind === KIND.bird);
  out = run(life, 2, {light: null, presence: 0}, 10000);
  assert.ok(out.a[birds[0].index * 4 + 2] > .5 && out.a[birds[1].index * 4 + 2] < .05, 'the bird is at its first perch');
  assert.equal(life.act(birds[0].index, 12000), true);
  out = run(life, 3, {light: null, presence: 0}, 12000);
  assert.ok(out.a[birds[0].index * 4 + 2] < .05 && out.a[birds[1].index * 4 + 2] > .5, 'and now at its second');
  assert.equal(life.act(0, 0), false, 'bare ground has no answer');
});

test('a bird answers where it is seen: up on its standing tree, not only where it lies asleep', () => {
  const [vx, vy, vz] = EYE.map((v, i) => v - TARGET[i]), view = [vx / vy, vz / vy], maps = Array.from({length: LAYERS}, () => new Uint8Array(1));
  for (const [ward, build] of Object.entries(PLATES)) {
    const {parts} = preparePlate(build()), birds = parts.filter(p => p.kind === KIND.bird), life = createLife(parts), input = {light: birds[0].centre, view, maps, mapW: 1, mapH: 1};
    const awake = run(life, 2, input), turn = birds[0].hinge * awake.a[birds[0].index * 4 + 1], h = birds[0].foot - birds[0].centre[1];
    const up = h * Math.sin(turn), seen = [birds[0].centre[0] - view[0] * up, birds[0].foot - h * Math.cos(turn) - view[1] * up]; // the lid behind it, along the eye's line
    const out = run(life, 3, {...input, light: seen}, 2000);
    assert.ok(out.a[birds[0].index * 4 + 2] < .05 && out.a[birds[1].index * 4 + 2] > .5, `${ward}: the hand rests on the bird and it goes over`);
  }
});

test('the box mesh is closed into the ranges the renderer draws', () => {
  const box = buildBox();
  assert.equal(box.data.length, box.total * BOX_VERTEX.stride);
  assert.ok(0 < box.lidTop && box.lidTop < box.total);
  for (let i = 0; i < box.lidTop; i++) assert.equal(box.data[i * BOX_VERTEX.stride + BOX_VERTEX.mat], 0, 'the lid top comes first');
  assert.ok(box.data.every(Number.isFinite));
});

test('the scrolls fill their side of the box, and only the whole of the middle one follows the paper out of it', () => {
  const {data, total} = buildBox(), {stride, part, mat, position} = BOX_VERTEX;
  const {lift, rod} = ROLL_OUTLINE, reach = rod.map((x, i) => Math.abs(x - ROLLS[MIDDLE_ROLL].paper[i]));
  const corners = ROLLS.map(() => 0), looks = ROLLS.map(() => new Set());
  assert.equal(MIDDLE_ROLL * 2 + 1, ROLLS.length, 'there is a middle one');
  for (let i = 1; i < ROLLS.length; i++) {
    const gap = ROLLS[i].z - ROLLS[i].radius - ROLLS[i - 1].z - ROLLS[i - 1].radius;
    assert.ok(gap > 0 && gap < ROLLS[i].radius / 2, `scrolls ${i - 1} and ${i} lie side by side, ${gap} apart`);
  }
  for (let i = 0; i < total * stride; i += stride) {
    const [x, y, z] = data.subarray(i + position, i + position + 3), id = data[i + part];
    const roll = ROLLS.findIndex(r => Math.hypot(y - r.y, z - r.z) <= r.radius + lift && x >= r.paper[0] - reach[0] - 1e-3 && x <= r.paper[1] + reach[1] + 1e-3 && (id === PART.middleRoll || id === PART.otherRolls));
    assert.equal(id === PART.middleRoll, roll === MIDDLE_ROLL, 'the outline its picture is cut by holds all of the middle one');
    assert.equal(id === PART.otherRolls, roll >= 0 && roll !== MIDDLE_ROLL);
    if (roll >= 0) { corners[roll]++; looks[roll].add(data[i + mat]); }
  }
  assert.ok(corners[MIDDLE_ROLL] && corners.every(n => n === corners[MIDDLE_ROLL]), 'every one is made alike');
  for (const [i, {cover}] of ROLLS.entries()) assert.ok(looks[i].has(CONTENT[cover]) && looks[i].has(CONTENT.cord) && looks[i].has(CONTENT.gold));
});

test('a cord keeps its length, stays on the floor and out of the box, and comes to rest', async () => {
  const {createCord, cordTube} = await import('../src/studies/toji/plate/cord.js');
  const anchor = [40, -72, 239], out = [0, 1], cord = createCord({anchor, out});
  cord.settle();
  const rest = cord.points.map(p => [...p]);
  cord.step(1 / 60, {kick: 420});
  for (let i = 0; i < 30; i++) cord.step(1 / 60, {ax: 3000});
  const tip = cord.points.at(-1);
  assert.ok(Math.hypot(tip[0] - rest.at(-1)[0], tip[2] - rest.at(-1)[2]) > 1, 'a pull moves the tail');
  for (let i = 0; i < 600; i++) cord.step(1 / 60);
  assert.deepEqual(cord.points[0], anchor);
  for (let i = 1; i < cord.points.length; i++) {
    const a = cord.points[i - 1], b = cord.points[i], length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    assert.ok(Math.abs(length - cord.seg) < cord.seg * .06, `link ${i} is ${length}`);
    assert.ok(b[1] >= -92.5 - 1e-6, 'never below the floor');
    assert.ok(b[2] >= anchor[2] + 2 - 1e-6, 'never inside the box');
  }
  const before = cord.points.map(p => [...p]);
  for (let i = 0; i < 60; i++) cord.step(1 / 60);
  cord.points.forEach((p, i) => assert.ok(Math.hypot(p[0] - before[i][0], p[1] - before[i][1], p[2] - before[i][2]) < .05, `node ${i} is at rest`));
  const tube = cordTube(cord.points, out);
  assert.equal(tube.length, (cord.points.length - 1) * 6 * 6 * BOX_VERTEX.stride);
  assert.ok(tube.every(Number.isFinite));
});

test('preparePlate reports zero-area fills while ignoring pure line work', () => {
  const base = {id: 'z', kind: KIND.still, group: 'z', order: 0, layer: 0, mat: MAT.gold, reach: 1, thick: 0, bias: 0, anchor: [0, 0], fills: [], lines: []};
  assert.match(preparePlate([{...base, fills: [{d: [[0, 0], [10, 0], [20, 0]], soft: 0, crisp: 1}]}]).errors.join(), /z: zero-area fill/);
  assert.match(preparePlate([{...base, fills: [{d: [[5, 5], [5, 5], [5, 5]], soft: 0, crisp: 1}]}]).errors.join(), /z: zero-area fill/);
  assert.deepEqual(preparePlate([{...base, lines: [{d: [[0, 0], [10, 0]], w: 1, amp: 1}]}]).errors, []);
});

test('vocab builders reject mismatched widths and empty arrays', () => {
  assert.throws(() => stream('w', [[0, 0], [20, 10]], [5]), /stream.*widths/);
  assert.throws(() => shell('sh', []), /shell.*spots/);
  assert.throws(() => steppingStones('ss', []), /steppingStones.*points/);
});

test('a relief piece stays on the lid and in its atlas, and packs its channel, height and material', async () => {
  const {reliefsByMaterial, reliefAtlasUrl} = await import('../src/studies/toji/plate/reliefs.js');
  let seen = 0;
  for await (const [ward, build] of seasonalPlates()) {
    const {parts} = preparePlate(build()), reliefs = parts.filter(p => p.relief);
    seen += reliefs.length;
    if (reliefs.length) assert.ok(existsSync(new URL(reliefAtlasUrl(ward))), `${ward} has its atlas`);
    for (const {id, relief: {rect: [x, z, w, h], tile: [u, v, du, dv]}} of reliefs) {
      assert.ok(Math.abs(x) <= PLATE.halfW && x + w <= PLATE.halfW && Math.abs(z) <= PLATE.halfH && z + h <= PLATE.halfH, `${id} on the lid`);
      assert.ok(u >= 0 && u + du <= 1 && v >= 0 && v + dv <= 1 / 3 + 1e-6, `${id}: its tile lies in the first of the three planes`);
    }
    for (const powder of [false, true]) for (const [mat, data] of reliefsByMaterial(parts, powder)) {
      assert.ok(MATERIALS[mat] && data.length % (PART_VERTEX.stride * 3) === 0 && data.every(Number.isFinite));
      for (let i = 0; i < data.length; i += PART_VERTEX.stride) {
        const p = parts[data[i + PART_VERTEX.owner] - 1].relief;
        assert.ok(p.powder === powder && Math.abs(data[i + PART_VERTEX.normal] - p.rise) < 1e-5);
        assert.ok(p.layers.some(([m, channel]) => m === mat && data[i + PART_VERTEX.mat] === mat && data[i + PART_VERTEX.flag] === channel));
      }
    }
  }
  assert.ok(seen > 0);
});

test('a solid piece raises only the cells its materials lie in, and leaves no hole in its outline', async () => {
  const {reliefsByMaterial} = await import('../src/studies/toji/plate/reliefs.js'), {stride, position, owner} = PART_VERTEX, corners = 6;
  let kept = 0, whole = 0;
  for await (const [ward, build] of seasonalPlates()) {
    const {parts} = preparePlate(build()), solid = parts.filter(p => p.relief && !p.relief.powder), cells = new Map(solid.map(p => [p.index, []]));
    for (const data of reliefsByMaterial(solid).values()) for (let i = 0; i < data.length; i += stride * corners) {
      const far = i + stride * 2; // the second corner of the cell's first triangle is across from the first
      cells.get(data[i + owner]).push([data[i + position], data[i + position + 2], data[far + position], data[far + position + 2]]);
    }
    for (const p of solid) {
      const own = cells.get(p.index), {rect: [left, top, w, h], layers} = p.relief, [[x0, z0, x1, z1]] = own, area = (x1 - x0) * (z1 - z0);
      kept += own.length; whole += Math.round(w * h / area) * layers.length;
      // The outlines come from the piece's cover as it was drawn, not from its cells. A storey's may run over its own edge by their coarser grid.
      for (const {d} of p.fills) for (const [px, pz] of d) {
        const x = Math.min(left + w, Math.max(left, px)), z = Math.min(top + h, Math.max(top, pz)), hair = 1e-4; // the grid is in 32-bit floats
        assert.ok(own.some(([l, t, r, b]) => x >= l - hair && x <= r + hair && z >= t - hair && z <= b + hair), `${ward}: ${p.id} has no cell at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
  }
  assert.ok(kept < whole * .6, `${kept} of ${whole} cells are raised`);
});

test('the cells of a piece are read right at another scale and for each storey of a tower, and missing ones are a mistake', async () => {
  const {reliefsByMaterial} = await import('../src/studies/toji/plate/reliefs.js'), {stride, uv} = PART_VERTEX;
  /** A piece of 2 x 4 blocks with material in the third row's right one alone, its rows a0 to b0 of the whole. */
  const piece = (w, h, [a0, b0], /** @type {{grid: number[], gold?: string}} */ cells = {grid: [2, 4], gold: btoa(String.fromCharCode(0b00000100))}) => ({index: 1, foot: 0, anchor: [0, 0], hinge: 0, kind: KIND.pine,
    relief: {rect: [0, 0, w, h], tile: [0, a0, 1, b0 - a0], band: [a0, b0], cells, rise: 1, layers: [[MAT.gold, 0, 0]], powder: false, kiri: 0}});
  const reach = p => {
    const data = reliefsByMaterial([p]).get(MAT.gold), at = k => Array.from({length: data.length / stride}, (_, i) => data[i * stride + uv + k]);
    return data.length ? [Math.min(...at(0)), Math.min(...at(1)), Math.max(...at(0)), Math.max(...at(1))].map(v => +v.toFixed(4)) : null;
  };
  assert.deepEqual(reach(piece(24, 48, [0, 1])), [.5, .5, 1, .75], 'whole blocks: the block and no more');
  const [l, t, r, b] = reach(piece(21, 42, [0, 1]));
  assert.ok(l <= .5 && l > .5 - 1 / 7 && t <= .5 && t > .5 - 1 / 14 && r === 1 && b >= .75 && b < .75 + 1 / 14, 'cells that straddle an edge are kept');
  assert.equal(reach(piece(24, 24, [0, .5])), null, 'the upper storey has none of it');
  assert.deepEqual(reach(piece(24, 24, [.5, 1])), [.5, .5, 1, .75], 'the lower storey has all of it');
  assert.throws(() => reach(piece(24, 48, [0, 1], {grid: [2, 4]})), /without the cells of gold/);
});

test('a season swaps the pictures and may leave a piece out, but a name no season has is an error', async () => {
  const parts = async season => { setSeason(season); await loadSeason(); return PLATES.W_YAMASHINA().filter(p => p.relief); };
  const own = await parts(null), ids = list => list.map(p => p.id), leafless = ids(own).filter(id => !/-leaves$/.test(id));
  assert.ok(leafless.length < own.length, 'the ward has fallen leaves in autumn');
  try {
    assert.deepEqual(ids(await parts('autumn')), ids(own), 'a season that does not change the ward draws its own plate');
    for (const season of /** @type {const} */ (['summer', 'winter'])) assert.deepEqual(ids(await parts(season)), leafless, `${season} has no fallen leaves`);
    assert.throws(() => relief('W_YAMASHINA', 'maple-z', 0, 0), /no relief piece maple-z/);
  } finally { setSeason(null); }
});

test('a tree keeps its trunk through the year: the same foot and, class for class, the same metal under the leaves', async () => {
  const TREES = /^(?!rock-).*(maple|sakura(-[a-d])?$|shii|ginkgo$|pine|tachibana$|plum)/, trees = async (build, season) => {
    setSeason(season); await loadSeason();
    return new Map(build().filter(p => p.relief && TREES.test(p.id)).map(p => [p.id, p]));
  };
  const metals = p => new Set(p.relief.layers.map(([mat]) => mat));
  try {
    for (const [ward, build] of Object.entries(PLATES)) {
      const own = await trees(build, null);
      for (const season of SEASONS) {
        const now = await trees(build, season);
        assert.deepEqual([...now.keys()], [...own.keys()], `${ward} ${season}: no tree comes or goes`);
        for (const [id, p] of now) {
          assert.deepEqual(p.anchor, own.get(id).anchor, `${ward} ${season}: ${id} stands where it stood`);
          const trunk = [MAT.silver, MAT.rockLobeOlive, MAT.hyomonGold, MAT.lacquer, MAT.rockLobeGold, MAT.toyamaGold].find(m => metals(own.get(id)).has(m)) ?? MAT.gold;
          assert.ok(metals(p).has(trunk), `${ward} ${season}: ${id} keeps its trunk's metal`);
        }
      }
    }
  } finally { setSeason(null); }
});

test('a bird laid clear of the needles is that much above its branch, and nowhere else', () => {
  const lay = clear => preparePlate([...relief('W_SAKYO', 'near-pine', -305, 178), ...reliefBird('W_SAKYO', 'uguisu', [[-280, 130, 1, 'near-pine', clear]])]).parts.find(p => p.kind === KIND.bird).relief;
  const [on, over] = [lay(undefined), lay(2)];
  assert.deepEqual(over.layers.map(([, , lift], i) => +(lift - on.layers[i][2]).toFixed(6)), on.layers.map(() => 2));
  assert.deepEqual([over.rect, over.tile, over.rise], [on.rect, on.tile, on.rise]);
});

test('each bird sits on its tree: its foot at the bare branch the picture names, swaying and standing with the tree', async () => {
  for await (const [ward, build] of seasonalPlates()) {
    const {parts} = preparePlate(build()), birds = parts.filter(p => p.kind === KIND.bird);
    const state = run(createLife(parts), 3, {light: [-200, 130]});
    for (const bird of birds) {
      const tree = parts.find(p => p.group === bird.attach && p.perch);
      assert.ok(bird.treeRider && tree, `${ward}: ${bird.id} rides a tree`);
      const [x, z] = bird.branch ?? tree.perch, [x0, z0, x1, z1] = bird.bounds;
      assert.ok(x > x0 && x < x1 && Math.abs(z1 - z) < (z1 - z0) / 4, `${ward}: ${bird.id} has its foot on the perch`);
      const [tx0, tz0, tx1, tz1] = tree.bounds;
      assert.ok(x > tx0 && x < tx1 && z > tz0 && z < tz1, `${ward}: the perch is in the tree`);
      for (const k of [0, 1]) assert.equal(state.a[bird.index * 4 + k], state.a[tree.index * 4 + k], `${ward}: ${bird.id} moves with its tree`);
    }
  }
});

test('preparePlate validates motionWith and rigid groups', () => {
  const basePart = {id: 'a', kind: KIND.tier, group: 'g', order: 0, layer: 2, mat: MAT.gold, reach: 1, thick: 0, bias: 0, anchor: [0, 0], fills: [{d: [[0, 0], [2, 0], [2, 2]], soft: 0, crisp: 1}], lines: []};

  assert.match(preparePlate([{...basePart, motionWith: 'missing'}]).errors.join(), /motionWith unknown/);
  assert.match(preparePlate([{...basePart, motionWith: 'a'}]).errors.join(), /motionWith self/);
  assert.match(preparePlate([basePart, {...basePart, id: 'b', group: 'other', motionWith: 'a'}]).errors.join(), /motionWith crosses group/);
  assert.match(preparePlate([{...basePart, motionWith: 'b'}, {...basePart, id: 'b', motionWith: 'a'}]).errors.join(), /motionWith cycle/);
  assert.match(preparePlate([basePart, {...basePart, id: 'b', kind: KIND.bird}, {...basePart, id: 'c', motionWith: 'b'}]).errors.join(), /motionWith bird/);
  assert.match(preparePlate([{...basePart, rigidGroup: true}, {...basePart, id: 'b', rigidGroup: true}]).errors.join(), /multiple rigidGroup/);
});

// ---- three.js renderer (T0–T1): pure data checks. The WebGL side is checked by screenshots (.claude/dispatch/shot.mjs). ----
import {existsSync, readFileSync} from 'node:fs';
import {MATERIALS, BOX_MATERIALS, STATE_WIDTH, STATE_HEIGHT, GROUND_GLSL, RELIEF_MOTION_GLSL, packLifeState, sliceBox, bakeSoftLayer} from '../src/studies/toji/plate/three-pack.js';
import {PART_VERTEX} from '../src/studies/toji/plate/mesh-geometry.js';
import {createThreeRenderer} from '../src/studies/toji/plate/three-renderer.js';

test('three: every MAT has a material entry with sane physical parameters', () => {
  for (const [name, id] of Object.entries(MAT)) {
    const m = MATERIALS[id];
    assert.ok(m, `MAT.${name} has a MeshPhysicalMaterial entry`);
    for (const k of ['metalness', 'roughness', 'clearcoat']) assert.ok(m[k] >= 0 && m[k] <= 1, `${name}.${k} in 0..1`);
    assert.match(m.color, /^#[0-9a-f]{6}$/i); assert.match(m.paint, /^#[0-9a-f]{6}$/i);
  }
  assert.ok(MATERIALS[MAT.lacquer].clearcoat === 1 && MATERIALS[MAT.aogai].iridescence > 0 && MATERIALS[MAT.lamp].glow === true);
  assert.ok(MATERIALS[MAT.gold].metalness === 1 && MATERIALS[MAT.gold].flake > 0);
});

test('three: the box splits into materials the renderer knows, losing no vertex', () => {
  const box = buildBox();
  const lid = sliceBox(box.data, 0, box.lidTop), rest = sliceBox(box.data, box.lidTop, box.total);
  assert.equal([...lid.keys()].join(), '0');
  for (const id of rest.keys()) assert.ok(BOX_MATERIALS[id], `box id ${id} has a material`);
  let n = 0; for (const s of [...lid.values(), ...rest.values()]) { n += s.position.length / 3; assert.equal(s.part.length, s.position.length / 3); }
  assert.equal(n, box.total);
});

test('three: life state packs into one float texture, row 0 = a, row 1 = b', () => {
  const life = createLife(preparePlate(PLATES.W_MINAMI()).parts);
  const out = packLifeState(life.a, life.b);
  assert.equal(out.length, STATE_WIDTH * STATE_HEIGHT * 4);
  life.a[4 * 3 + 1] = .5; life.b[4 * 3 + 2] = 7;
  packLifeState(life.a, life.b, out);
  assert.equal(out[3 * 4 + 1], .5, 'part 3 stand sits at texel 3 of row 0');
  assert.equal(out[STATE_WIDTH * 4 + 3 * 4 + 2], 7, 'part 3 lift sits at texel 3 of row 1');
  assert.throws(() => packLifeState(new Float32Array(3), life.b));
});

test('three: renderer factory has the plate renderer entry point', () => {
  assert.equal(typeof createThreeRenderer, 'function');
});

test('three: bakeSoftLayer blurs layer 0 alpha at quarter scale cleanly', () => {
  const w = 64, h = 40, rgba = new Uint8Array(w * h * 4);
  for (let y = 16; y < 24; y++) for (let x = 24; x < 40; x++) rgba[(y * w + x) * 4] = 255;
  const {data, sw, sh} = bakeSoftLayer(rgba, w, h);
  assert.equal(sw, Math.round(w / 4));
  assert.equal(sh, Math.round(h / 4));
  assert.equal(data.length, sw * sh);
  for (let i = 0; i < data.length; i++) assert.ok(Number.isFinite(data[i]) && data[i] >= 0 && data[i] <= 1);
  const center = data[Math.floor(sh / 2) * sw + Math.floor(sw / 2)];
  const edge = data[0];
  assert.ok(center > .1 && edge < center * .05, `center ${center} drops toward edge ${edge}`);
});

test('bake: bakeSoftField is bit for bit three-pack bakeSoftLayer (the faster one holds to the reference)', () => {
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
  for (const [w, h] of [[64, 40], [100, 63], [256, 158], [1152, 712]]) {
    const rgba = new Uint8Array(w * h * 4);
    for (let i = 0; i < rgba.length; i++) rgba[i] = rnd() < .4 ? 0 : Math.floor(rnd() * 256);
    const a = bakeSoftLayer(rgba, w, h), b = bakeSoftField(rgba, w, h);
    assert.equal(b.sw, a.sw); assert.equal(b.sh, a.sh);
    assert.ok(Buffer.from(b.data.buffer).equals(Buffer.from(a.data.buffer)), `${w}x${h}: same floats`);
  }
});

test('three: the relief motion shader reads groundY from soft/ident maps and renderer lazy-imports three', () => {
  assert.ok(RELIEF_MOTION_GLSL.includes(GROUND_GLSL));
  assert.ok(GROUND_GLSL.includes('uSoft0') && GROUND_GLSL.includes('uIdent0') && GROUND_GLSL.includes('groundY'));
  const src = readFileSync(new URL('../src/studies/toji/renderer.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /^\s*import\s+[^;]*three-renderer\.js/m);
  assert.match(src, /import\(\s*'\.\/plate\/three-renderer\.js'\s*\)/);
});

test('three: the relief motion shader rests each vertex on the ground under it', () => {
  {
    const glsl = RELIEF_MOTION_GLSL;
    assert.ok(glsl.includes(GROUND_GLSL) && glsl.includes('groundY(q)') && glsl.includes('groundY(vec2(q.x,foot))'));
    assert.ok(!glsl.includes('groundY(anchor)'), 'a tree is no longer one flat plane at its anchor height');
  }
});

test('no part above layer 0 is left to be painted on the lid: each is a relief piece', () => {
  for (const [ward, build] of Object.entries(PLATES)) {
    const {parts, errors} = preparePlate(build());
    assert.deepEqual(errors, [], `${ward} preparePlate errors`);
    const left = parts.filter(q => !q.relief && q.layer > 0);
    assert.deepEqual(left.map(q => q.id), [], `${ward}: nothing is left for a placeholder`);
  }
});

test('material ids are unique; id 16 (muraSilver, retired 2026-11-24) is not reused', () => {
  assert.equal(new Set(Object.values(MAT)).size, Object.keys(MAT).length, 'material ids are unique');
  assert.ok(!Object.values(MAT).includes(16), 'retired ids stay retired');
});

test('D3 density field falls from 1 on a part to 0 beyond the falloff, smoothly and in range', () => {
  const w = 128, h = 80, mask = new Float32Array(w * h);
  for (let z = 30; z < 50; z++) for (let x = 14; x < 26; x++) mask[z * w + x] = 1; // a heavy block; plate is 720 wide so a texel is 5.6 units
  const f = densityFromMask(mask, w, h, 60);
  const at = x => f[40 * w + x];
  assert.ok(at(20) > 200 && at(20) <= 255, 'peak stays high');
  for (let x = 20; x < 80; x++) assert.ok(at(x + 1) <= at(x), `monotone at ${x}`);
  assert.equal(at(110), 0, 'far away is empty');
  assert.ok(densityFromMask(new Float32Array(w * h), w, h, 60).every(v => v === 0), 'no parts, no density');
});


import {blankStats} from '../src/studies/toji/plate/fillers.js';

test('blankStats measures bare ground by distance to the nearest drawn texel', () => {
  const w = 41, h = 21, drawn = new Uint8Array(w * h);
  assert.equal(blankStats(drawn, w, h, 1).radius, Infinity);
  drawn[10 * w + 20] = 1;
  const one = blankStats(drawn, w, h, 1, 5);
  // Chamfer 3-4 overestimates the Euclidean corner distance (~22.4) by at most ~8%.
  assert.ok(one.radius > 21 && one.radius < 25, `radius ${one.radius}`);
  assert.ok(one.ratio > .8 && one.ratio < 1);
  drawn.fill(1);
  assert.deepEqual(blankStats(drawn, w, h, 1), {ratio: 0, radius: 0});
});


test('patina: materials move toward their aged values, and the contact field falls in a straight line', async () => {
  const {MATERIALS, agedSpec} = await import('../src/studies/toji/plate/three-pack.js');
  const gold = MATERIALS[MAT.gold];
  assert.equal(agedSpec(gold, 0), gold, 'as new: the entry itself');
  assert.equal(agedSpec(MATERIALS[MAT.coral], 1), MATERIALS[MAT.coral], 'coral does not age');
  const old = agedSpec(gold, 1), half = agedSpec(gold, .5);
  assert.equal(old.color, gold.aged.color);
  assert.equal(old.roughness, gold.aged.roughness);
  assert.ok(half.roughness > gold.roughness && half.roughness < old.roughness);
  assert.match(half.color, /^#[0-9a-f]{6}$/);
  assert.equal(gold.color, '#cf9e48', 'the table is not written to');
  // One texel of contact in the middle of a row: without softening the field drops by the same step per texel.
  const w = 64, h = 8, mask = new Float32Array(w * h); mask[4 * w + 32] = 1;
  const f = densityFromMask(mask, w, h, 720 / w * 10, false);
  assert.equal(f[4 * w + 32], 255);
  assert.ok(Math.abs((f[4 * w + 33] - f[4 * w + 34]) - (f[4 * w + 36] - f[4 * w + 37])) <= 1, 'straight fall');
  assert.equal(f[4 * w + 32 + 12], 0, 'nothing beyond the falloff');
});

test('doha: no piece or rock of a pilot ward is a copy of another (plate-doha-similar.mjs)', async () => {
  for (const ward of dohaWards) {
    const r = await similar(ward);
    for (const kind of ['tongues', 'banks', 'rocks']) if (r[kind]) assert.ok(r[kind].d >= r.threshold[kind], `${ward} ${kind}: ${r[kind].a} and ${r[kind].b} differ by ${r[kind].d.toFixed(3)}, under ${r.threshold[kind]}`);
  }
});
test('doha: a hand-drawn outline is only shaken by the jitter; a ridge sinks at both ends', () => {
  const p = [[-30, 0], [-16, -10], [2, -12], [22, -6], [32, 4], [20, 12], [0, 10], [-18, 14]];
  const a = tongueGeom({p, seed: 1}).outline, b = tongueGeom({p, seed: 99}).outline;
  assert.equal(a.length, b.length);
  a.forEach((q, i) => assert.ok(Math.hypot(q[0] - b[i][0], q[1] - b[i][1]) <= 2 * JITTER + 1e-6, 'two seeds differ by no more than the jitter'));
  const g = bankGeom({ridge: [[0, 0], [40, -20], [80, -26], [120, -10], [150, 0]], depth: 40, seed: 3});
  assert.ok(g.ridge[0][2] < .02 && g.ridge[g.ridge.length - 1][2] < .02, 'crest strength is 0 at both ends');
  assert.ok(g.ridge.some(q => q[2] > .8), 'and strong in the middle');
  assert.ok(g.ridge.every(q => q[4] >= 0), 'normals point down the plate');
});

test('age in years: a new lid is 0, the curve only rises, and the Hatsune set (1639) sits near the top', async () => {
  const {ageFromYears, CALIBRATION_YEARS} = await import('../src/studies/toji/plate/three-pack.js');
  assert.equal(ageFromYears(0), 0);
  assert.equal(ageFromYears(-5), 0);
  assert.equal(ageFromYears('x'), 0);
  let last = 0;
  for (const y of [10, 50, 100, 200, CALIBRATION_YEARS, 1000]) { const a = ageFromYears(y); assert.ok(a > last && a < 1, `${y} years`); last = a; }
  assert.ok(ageFromYears(CALIBRATION_YEARS) > .9 && ageFromYears(CALIBRATION_YEARS) < .95, 'the Hatsune set is the fixed point');
});


test('material table: the GLSL arrays hold the table exactly, and kinds are compared by name, never by number', async () => {
  const {MAT_LOOK_GLSL, MAKIE_GROUND_FRAG_GLSL, MAKIE_GROUND_PARS_GLSL, MATERIALS} = await import('../src/studies/toji/plate/three-pack.js');
  // The ground shader never compares a material id with a number: it reads the material's row once (its recipe, its metal).
  const ground = MAKIE_GROUND_PARS_GLSL + MAKIE_GROUND_FRAG_GLSL;
  assert.deepEqual(ground.match(/\bmat\s*(==|!=|>=|<=|<|>)\s*[0-9]+/g) ?? [], [], 'no material id is compared with a number');
  assert.equal((ground.match(/T_RECIPE\[mi\]/g) ?? []).length, 1, 'the recipe is read in one place');
  assert.ok(!/\brc\s*(==|!=)\s*[0-9]/.test(ground), 'a recipe is compared with its named constant');
  const {MAT_LOOK, COAT_KIND} = await import('../src/studies/toji/plate/mat.js');
  const column = name => { const m = MAT_LOOK_GLSL.match(new RegExp(`T_${name}\\[(\\d+)\\]=\\w+\\[\\d+\\]\\(([^)]*)\\);`)); assert.ok(m, `column ${name}`); return m[2].split(','); };
  const {MAT} = await import('../src/studies/toji/plate/mat.js');
  // One row per id up to the highest MAT id (the GLSL arrays are that long), read from the table, not counted here.
  const rows = Array.from({length: Math.max(...Object.values(MAT)) + 1}, (_, id) => MAT_LOOK[id] ?? MAT_LOOK[0]);
  assert.deepEqual(column('CH').map(Number), rows.map(r => r.ch));
  assert.deepEqual(column('LH').map(Number), rows.map(r => r.lh));
  assert.deepEqual(column('FLAKE_D').map(Number), rows.map(r => r.flakeD));
  assert.deepEqual(column('FLAKE_CELL').map(Number), rows.map(r => r.flakeCell));
  assert.deepEqual(column('COAT').map(Number), rows.map(r => COAT_KIND[r.coat]));
  assert.deepEqual(column('DENSITY'), rows.map(r => String(r.density)));
  assert.ok(column('CH').every(text => /[.e]/.test(text)), 'floats are written as floats');
  assert.equal((MAKIE_GROUND_FRAG_GLSL.match(/T_[A-Z_]+\[mi\]\s*(==|!=|<|>)=?\s*[0-9]/g) ?? []).filter(hit => !/>0\.$/.test(hit) && !/>\s*0$/.test(hit)).length, 0, 'a kind is compared with its named constant');
  // Step 3: the mesh materials are MAT_LOOK's `mesh` column; MATERIALS is that column, not a second table.
  assert.deepEqual(Object.keys(MATERIALS).map(Number).sort((a, b) => a - b), Object.values(MAT).sort((a, b) => a - b), 'MATERIALS has every MAT and only those');
  for (const [id, spec] of Object.entries(MATERIALS)) assert.equal(spec, MAT_LOOK[id].mesh, `MATERIALS[${id}] is MAT_LOOK[${id}].mesh`);
  assert.equal(MAT_LOOK[0].mesh, null, 'the unlisted row has no mesh');
});

// Behaviour (docs/plans/2026-11-18-material-table.md, steps 4b and 4c): how a fill is painted is its part material's `fine`
// column (mat.js); the fill carries only the geometry its kind needs (f.wedge, f.fade), and no flags that name the kind.
test('material table: every fill is painted as its part material says (fine), in every ward', async () => {
  const {readFileSync} = await import('node:fs');
  /** @typedef {import('../src/studies/toji/plate/mat.js').FineKind} FineKind */
  const shaped = /** @type {Set<FineKind>} */ (new Set([FINE.wedge, FINE.powder]));
  for (const ward of Object.keys(PLATES)) {
    for (const p of preparePlate(PLATES[ward]()).parts) {
      const fine = lookOf(p.mat).fine;
      assert.ok(Object.values(FINE).includes(fine), `${ward} ${p.id}: fine is a FINE kind`);
      if (p.relief) continue; // its form is the picture's (reliefs.js), not painted from its fill
      assert.notEqual(fine, FINE.ridge, `${ward} ${p.id}: a far mountain is a relief piece; nothing paints one`);
      if (shaped.has(fine)) assert.ok(p.layer === 0, `${ward} ${p.id}: a shaped powder is ground (layer 0)`);
      for (const f of p.fills) {
        assert.equal(Boolean(f.wedge), fine === FINE.wedge, `${ward} ${p.id}: a fill has a wedge exactly when its material is a bank`);
        assert.ok(!('tongue' in f) && !('far' in (f.wedge ?? {})), `${ward} ${p.id}: no kind flags on the fill (the material says it)`);
        if (f.fade) assert.equal(fine, FINE.powder, `${ward} ${p.id}: only a powder material fades from its edge`);
      }
    }
  }
  const bake = readFileSync(new URL('../src/studies/toji/plate/bake.js', import.meta.url), 'utf8');
  assert.deepEqual(bake.match(/\.far\b|f\.tongue\b/g) ?? [], [], 'bake.js does not read the fill flags');
  const glb = readFileSync(new URL('../src/studies/toji/plate/export-glb.js', import.meta.url), 'utf8');
  assert.ok(!/\[MAT\.\w+\]:\s*'#/.test(glb), 'export-glb.js has no colour table of its own (MAT_LOOK refColour)');
});

// Behaviour (docs/plans/2026-11-18-material-table.md §8.17): mNashiji and mMetal read what mSetLightAt set for the pixel (its
// light, and its chips and metal at one position), so every shader that calls them sets it first. What comes before even that is where the light
// is (mSetKey, once a pixel); mSetLight alone may only turn the light again afterwards, for a surface without powder (a cut sheet's lip): each
// mSetLightAt spells the whole search for chips out again, about a second of the lid's cold compile (2026-12-25).
test('ground shaders: every shader that paints nashiji or metal sets the light and position first (mSetLightAt)', async () => {
  const pack = await import('../src/studies/toji/plate/three-pack.js');
  const shaders = Object.entries(pack).filter(([name, value]) => typeof value === 'string' && name.endsWith('_FRAG_GLSL')).map(([name, src]) => [name, src.includes('void main') ? src.slice(src.indexOf('void main')) : src]); // a shader that carries the library checks its main
  const users = shaders.filter(([, src]) => /\b(mNashiji|mMetal)\(/.test(src));
  assert.ok(users.length >= 3, 'the lid, the box side and the mist paint nashiji or metal');
  for (const [name, src] of users) {
    const first = src.search(/\b(mNashiji|mMetal)\(/), set = src.indexOf('mSetLightAt(');
    assert.ok(set >= 0 && set < first, `${name} calls mSetLightAt before its first mNashiji or mMetal`);
    const key = src.indexOf('mSetKey(');
    assert.ok(key >= 0 && key < set && key === src.lastIndexOf('mSetKey('), `${name} says where the light is once, before mSetLightAt`);
  }
  for (const [name, src] of shaders) { const alone = src.search(/\bmSetLight\(/); assert.ok(alone < 0 || alone > src.indexOf('mSetLightAt('), `${name} sets the light alone only after mSetLightAt`); }
  assert.ok(!/\b(mNashiji|mMetal)\((kp|sp|vKyotoUv),/.test(pack.MAKIE_GROUND_PARS_GLSL + shaders.map(([, s]) => s).join('')), 'no call passes a position of its own');
});

test('what a piece shades as it lies goes with it when it stands, and what a rock beside it shades stays', async () => {
  const {REST_SHADE, restShade, stood} = await import('../src/studies/toji/plate/rest-shade.js'), {PLATE, KIND} = await import('../src/studies/toji/plate/vocab.js');
  const mapW = 2 * PLATE.halfW, mapH = 2 * PLATE.halfH, tower = 1, rock = 2, bird = 3; // a map texel a plate unit
  const map = new Uint8Array(mapW * mapH), paint = (id, x0, z0, x1, z1) => { for (let z = z0; z < z1; z++) map.fill(id, z * mapW + x0, z * mapW + x1); };
  paint(tower, 400, 100, 480, 300); paint(rock, 500, 240, 560, 300); paint(bird, 100, 100, 130, 120);
  const part = (index, kind, hinge) => ({index, kind, hinge, layer: 1}), parts = [part(tower, KIND.tier, 1.2), part(rock, KIND.rock, 0), part(bird, KIND.bird, 1.1)];
  const shade = restShade(parts, [map], mapW, mapH), out = new Uint8Array(REST_SHADE.width * REST_SHADE.height), a = new Float32Array(MAX_PARTS * 4);
  const at = (x, z) => out[Math.floor(z * REST_SHADE.height / mapH) * REST_SHADE.width + Math.floor(x * REST_SHADE.width / mapW)] / 255;
  for (const p of parts) a[p.index * 4 + 1] = STAND_REST;
  assert.equal(stood(shade, a, out), false, 'at rest the picture holds everywhere');
  a[tower * 4 + 1] = a[bird * 4 + 1] = 1;
  assert.equal(stood(shade, a, out), true);
  assert.ok(at(440, 200) > .95, 'under it nothing of its shade is left');
  assert.ok(at(530, 270) < .5 && at(530, 270) < at(500, 150), 'the rock keeps its own');
  assert.equal(at(250, 200), 0, 'nothing far off'); assert.equal(at(115, 110), 0, 'a bird is not in the picture');
  assert.equal(stood(shade, a, out), false, 'and nothing to send while nothing moves');
});

test('only a ward that raises all it has as one scene has the lid lit with it up, and at rest none of that light shows', async () => {
  const {risesAsOne, sceneUp} = await import('../src/studies/toji/plate/rest-shade.js'), {KIND} = await import('../src/studies/toji/plate/vocab.js');
  const part = (index, kind, scene, hinge = 1.1) => ({index, kind, scene, hinge, layer: 1});
  const court = [part(1, KIND.tier, 'court'), part(2, KIND.pine, 'court'), part(3, KIND.bird), part(4, KIND.rock, undefined, 0)];
  assert.deepEqual(risesAsOne(court).map(p => p.index), [1, 2], 'a bird is not in the picture and a rock does not stand');
  assert.deepEqual(risesAsOne([...court, part(5, KIND.tier)]), [], 'one piece that wakes by itself: there is no one lid with everything up');
  assert.deepEqual(risesAsOne([part(1, KIND.tier), part(2, KIND.tier)]), [], 'nor where each wakes by itself');
  const scene = risesAsOne(court), a = new Float32Array(MAX_PARTS * 4);
  for (const p of scene) a[p.index * 4 + 1] = STAND_REST;
  assert.ok(sceneUp(scene, a) < 1e-9);
  for (const p of scene) a[p.index * 4 + 1] = 1;
  assert.equal(sceneUp(scene, a), 1);
  assert.equal(sceneUp([], a), 0);
});

test('a boat shades the water it floats over, less and wider the higher it floats', async () => {
  const {AFLOAT, afloat, afloatShade, afloatUp} = await import('../src/studies/toji/plate/rest-shade.js');
  for (const [ward, build] of Object.entries(PLATES)) assert.ok(preparePlate(build()).parts.filter(p => p.flow && !p.flow.sinks).length <= 1, `${ward}: the shader knows of one boat`);
  assert.equal(afloat([{flow: {sinks: true}}, {}]), undefined, 'a leaf is no boat');
  const boat = {bounds: [-40, 100, 40, 120], fills: []}; // drawn by the canvas below, whatever is filled
  const doc = {createElement: () => { let dx, dz; return {width: 0, height: 0, getContext() { const {width: w, height: h} = this; return {
    setTransform(...m) { [dx, dz] = m.slice(4); },
    getImageData: () => ({data: Uint8ClampedArray.from({length: w * h * 4}, (_, i) => { const x = (i >> 2) % w - dx, z = Math.floor((i >> 2) / w) - dz; return x >= -40 && x < 40 && z >= 100 && z < 120 ? 255 : 0; })}),
  }; }}; }};
  const {rect: [x, z, w, h], data} = afloatShade(doc, boat), at = (px, pz) => [...data.subarray(((pz - z) * w + px - x) * 4, ((pz - z) * w + px - x) * 4 + 4)].map(v => v / 255);
  const [roomLow, roomHigh, shojiLow, shojiHigh] = at(0, 110);
  assert.ok(roomLow > .8 && roomLow > roomHigh + .15 && shojiLow > .95 && shojiLow >= shojiHigh, 'darkest right under it, low on the water');
  const [low, high] = at(0, 135); assert.ok(high > low + .03, 'floating high it reaches further');
  for (const edge of [at(x, 110), at(x + w - 1, 110), at(0, z), at(0, z + h - 1)]) assert.deepEqual(edge.map(v => v < .01), [true, true, true, true], 'and is gone at the edge of its picture, which the shader repeats outwards');
  assert.deepEqual([0, AFLOAT.low.up, AFLOAT.high.up, 99].map(afloatUp), [0, 0, 1, 1]);
});
