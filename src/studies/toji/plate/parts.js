// A plate's parts: validation, picking, and the life of each part.
// Every part moves through the same five states — asleep, breathing, awake, answering, afterglow —
// expressed as a few springs. Pure: no DOM, no WebGL.
import {KIND, PLATE, footAt} from './vocab.js';
import {stepSpring, stepDamped} from './spring.js';
import {perchRelief} from './reliefs.js';
import {minami, PIECES as minamiPieces} from './minami.js';
import {fushimi, PIECES as fushimiPieces} from './fushimi.js';
import {higashiyama, PIECES as higashiyamaPieces} from './higashiyama.js';
import {kita, PIECES as kitaPieces} from './kita.js';
import {ukyo, PIECES as ukyoPieces} from './ukyo.js';
import {nishikyo, PIECES as nishikyoPieces} from './nishikyo.js';
import {sakyo, PIECES as sakyoPieces} from './sakyo.js';
import {kamigyo, PIECES as kamigyoPieces} from './kamigyo.js';
import {shimogyo, PIECES as shimogyoPieces} from './shimogyo.js';
import {nakagyo, PIECES as nakagyoPieces} from './nakagyo.js';
import {yamashina, PIECES as yamashinaPieces} from './yamashina.js';

export const MAX_PARTS = 64, LAYERS = 4;
export const DWELL_MS = 400;
/** How far each kind stands up from the lid when fully awake, in radians. Rocks and mist do not hinge. */
export const HINGE = {[KIND.tier]: 1.2, [KIND.pine]: 1.1, [KIND.bird]: 1.1};
/** As high as anything comes over the lid, in plate units: the pagoda's finial. What is longer than that leans back further. */
const MAX_RISE = 272;
/** How near the hand has to come to a bird, in plate units: it is a small thing to point at. */
const BIRD_ROOM = 6;
/** Even at rest a standing part is never quite flat: the picture always has some body. */
export const STAND_REST = .14;
/** Composition and the source ground-piece specs used to measure it. */
const plateDefinitions = {
  W_MINAMI: {build: minami, pieces: minamiPieces},
  W_FUSHIMI: {build: fushimi, pieces: fushimiPieces},
  W_HIGASHIYAMA: {build: higashiyama, pieces: higashiyamaPieces},
  W_KITA: {build: kita, pieces: kitaPieces},
  W_UKYO: {build: ukyo, pieces: ukyoPieces},
  W_NISHIKYO: {build: nishikyo, pieces: nishikyoPieces},
  W_SAKYO: {build: sakyo, pieces: sakyoPieces},
  W_KAMIGYO: {build: kamigyo, pieces: kamigyoPieces},
  W_SHIMOGYO: {build: shimogyo, pieces: shimogyoPieces},
  W_NAKAGYO: {build: nakagyo, pieces: nakagyoPieces},
  W_YAMASHINA: {build: yamashina, pieces: yamashinaPieces},
};
export const PLATES = Object.fromEntries(Object.entries(plateDefinitions).map(([ward, {build}]) => [ward, build]));
export const platePieces = ward => plateDefinitions[ward].pieces;
export const hasPlate = ward => Object.hasOwn(PLATES, ward);

/** Bounds, centre and radius for each part; ids become 1-based indices (0 is the bare ground). */
export function preparePlate(parts) {
  // A bird sits on the perch of the tree that carries it (the bare branch its picture names), or on the one it brings itself: a second branch of that tree.
  parts = parts.map(p => {
    const carrier = p.attach && parts.find(t => t.group === p.attach && t.perch);
    if (!carrier || p.kind !== KIND.bird) return p;
    return {...perchRelief(p, p.branch ?? carrier.perch), anchor: [...carrier.anchor], treeRider: true};
  });
  const errors = [], seen = new Set();
  if (parts.length > MAX_PARTS - 1) errors.push(`too many parts: ${parts.length}`);
  const groupRoots = new Map();
  for (const p of parts) {
    if (!p.rigidGroup) continue;
    if (p.kind === KIND.bird) errors.push(`${p.id}: rigidGroup root cannot be a bird`);
    if (p.motionWith) errors.push(`${p.id}: rigidGroup root cannot have motionWith`);
    if (groupRoots.has(p.group)) errors.push(`${p.id}: multiple rigidGroup roots in ${p.group}`);
    else groupRoots.set(p.group, p.id);
  }
  parts = parts.map(p => {
    const rootId = groupRoots.get(p.group);
    // A rigid group moves as one: every member follows the root directly, even if it named a nearer owner.
    return rootId && rootId !== p.id ? {...p, motionWith: rootId} : p;
  });
  const byId = new Map(parts.map(p => [p.id, p]));
  const prepared = parts.map((p, i) => {
    if (seen.has(p.id)) errors.push(`duplicate id ${p.id}`);
    seen.add(p.id);
    if (!(p.layer >= 0 && p.layer < LAYERS)) errors.push(`${p.id}: layer ${p.layer}`);
    if (!p.fills.length && !p.lines.length) errors.push(`${p.id}: empty`);
    if (p.motionWith != null) {
      if (typeof p.motionWith !== 'string') errors.push(`${p.id}: bad motionWith`);
      else if (p.motionWith === p.id) errors.push(`${p.id}: motionWith self`);
      else {
        const target = byId.get(p.motionWith);
        if (!target) errors.push(`${p.id}: motionWith unknown part ${p.motionWith}`);
        else if (target.group !== p.group) errors.push(`${p.id}: motionWith crosses group`);
        else if (target.kind === KIND.bird) errors.push(`${p.id}: motionWith bird`);
        else {
          const visited = new Set([p.id]);
          let cur = target;
          while (cur && cur.motionWith != null) {
            if (visited.has(cur.id)) { errors.push(`${p.id}: motionWith cycle`); break; }
            visited.add(cur.id);
            cur = byId.get(cur.motionWith);
          }
        }
      }
    }
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const shape of [...p.fills, ...p.lines]) for (const [x, z] of shape.d) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) errors.push(`${p.id}: bad point`);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    }
    for (const f of p.fills) {
      if (f.d.length < 3 || f.soft < 0 || f.soft > 1 || f.crisp < 0 || f.crisp > 1) errors.push(`${p.id}: bad fill`);
      if (f.d.length >= 3) {
        let area = 0;
        for (let k = 0, n = f.d.length; k < n; k++) {
          const [ax, az] = f.d[k], [bx, bz] = f.d[(k + 1) % n];
          area += ax * bz - bx * az;
        }
        if (Math.abs(area) * .5 < 1e-6) errors.push(`${p.id}: zero-area fill`);
      }
    }
    return {...p, index: i + 1, bounds: [x0, z0, x1, z1], centre: [(x0 + x1) / 2, (z0 + z1) / 2], radius: Math.hypot(x1 - x0, z1 - z0) / 2};
  });
  // A group stands on one line: the lowest edge of its picture. A rider stands on its carrier's line.
  const foot = new Map(), top = new Map(), groupIndex = new Map();
  for (const p of prepared) {
    top.set(p.attach ?? p.group, Math.min(top.get(p.attach ?? p.group) ?? Infinity, p.bounds[1]));
    foot.set(p.group, Math.max(foot.get(p.group) ?? -Infinity, p.bounds[3]));
    // Groups are numbered from 1.
    if (!groupIndex.has(p.group)) groupIndex.set(p.group, groupIndex.size + 1);
    p.groupIndex = groupIndex.get(p.group);
  }
  for (const p of prepared) {
    if (p.attach && !foot.has(p.attach)) errors.push(`${p.id}: attached to unknown group ${p.attach}`);
    const stem = p.attach ?? p.group;
    p.foot = p.footLine ? Math.max(...p.footLine.map(q => q[1])) : foot.get(stem);
    p.hinge = p.kind in HINGE ? Math.min(HINGE[p.kind], Math.asin(Math.min(1, MAX_RISE / (p.foot - top.get(stem))))) : 0;
    if (p.footLine && p.fills.some(f => f.d.some(([x, z]) => z > footAt(p, x) + 2))) errors.push(`${p.id}: hangs below its foot line`);
    if ((p.kind === KIND.drift) !== Boolean(p.flow)) errors.push(`${p.id}: what drifts, and only that, has a flow`);
    if (p.layer === 0 && p.hinge) errors.push(`${p.id}: a standing part cannot live in the ground layer`);
  }
  return {parts: prepared, errors};
}

/** Topmost part under a plate point. `maps` is one Uint8Array of part indices per layer. */
export function partAt(maps, width, height, x, z) {
  const px = Math.floor((x + PLATE.halfW) / (PLATE.halfW * 2) * width), pz = Math.floor((z + PLATE.halfH) / (PLATE.halfH * 2) * height);
  if (px < 0 || pz < 0 || px >= width || pz >= height) return 0;
  for (let layer = maps.length - 1; layer >= 0; layer--) { const id = maps[layer][pz * width + px]; if (id) return id; }
  return 0;
}

const TAU = Math.PI * 2;
const spring = (x = 0) => ({x, v: 0});
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/**
 * The simulation. `update` advances every part and fills two Float32Arrays for the shader, indexed by part index
 * (slot 0 is the bare ground):
 *   a[i] = (sway, stand, rise, glow)   b[i] = (dx, dz, lift, group number)
 * sway: rotation in the part's own plane about its anchor; stand: 0 lying in the lacquer, 1 fully raised;
 * rise: how awake its gold and relief are; lift: extra height off the lid.
 * @param {any[]} parts
 * @param {{stateOf: (id: string) => any} | null} [before] the same ward's life in another season: its pieces go on from the pose they stood in
 */
export function createLife(parts, before = null) {
  const a = new Float32Array(MAX_PARTS * 4), b = new Float32Array(MAX_PARTS * 4);
  const groups = new Map();
  for (const p of parts) {
    if (!groups.has(p.group)) groups.set(p.group, {members: [], centre: [0, 0], perch: 0, near: 0, stand: 0});
    groups.get(p.group).members.push(p);
  }
  // Things that lie one over another in the picture are a scene: they rise together, each on its own line, so none comes up through another.
  /** @type {Map<string, any[]>} */
  const scenes = new Map();
  for (const g of groups.values()) {
    const {scene} = g.members[0];
    if (scene) scenes.set(scene, [...scenes.get(scene) ?? [], g]);
  }
  for (const g of groups.values()) {
    g.centre = [0, 1].map(k => g.members.reduce((s, p) => s + p.centre[k], 0) / g.members.length);
    g.radius = Math.max(...g.members.map(p => Math.hypot(p.centre[0] - g.centre[0], p.centre[1] - g.centre[1]) + p.radius * .5));
    g.orders = Math.max(...g.members.map(p => p.order)) + 1;
  }
  const state = parts.map((p, i) => before?.stateOf(p.id) ?? {wake: spring(.12), stand: spring(STAND_REST), glow: spring(), dx: spring(), dz: spring(), sway: spring(), lift: spring(), phase: (i * 2.399) % 6.283});
  const byId = new Map(parts.map(p => [p.id, p]));
  const motionLinks = [];
  for (const p of parts) {
    if (!p.motionWith) continue;
    let root = byId.get(p.motionWith);
    const seen = new Set([p.id]);
    while (root && root.motionWith && !seen.has(root.id)) {
      seen.add(root.id);
      root = byId.get(root.motionWith);
    }
    if (root) motionLinks.push([p, root]);
  }
  let dwellId = 0, dwellSince = 0, dwellFired = false, lastLight = null;

  /**
   * The bird seen under the hand, or 0. Its tree has carried it away from where it lies asleep, which is all partAt() knows of.
   * @param {[number,number]} light where the hand's line of sight meets the lid
   * @param {[number,number]} view how far that line goes in x and z for each unit it rises
   */
  function birdSeen([x, z], [vx, vz]) {
    const seen = parts.find(p => {
      const i = p.index * 4;
      if (p.kind !== KIND.bird || a[i + 2] < .5) return false;
      const turn = p.hinge * a[i + 1], up = (p.foot - z) / (vz * Math.sin(turn) + Math.cos(turn)); // from its foot, along the picture
      const at = [x + vx * up * Math.sin(turn), p.foot - up], [x0, z0, x1, z1] = p.bounds;
      return at[0] >= x0 - BIRD_ROOM && at[0] <= x1 + BIRD_ROOM && at[1] >= z0 - BIRD_ROOM && at[1] <= z1 + BIRD_ROOM;
    });
    return seen?.index ?? 0;
  }

  /** A direct answer from a part: a dwell, or a tap in close-up. */
  function act(index, time) {
    const p = parts[index - 1];
    if (!p) return false;
    const g = groups.get(p.group);
    for (const m of g.members) {
      const s = state[m.index - 1];
      s.glow.x = 1;
      if (m.kind === KIND.pine) s.sway.v += (m.order % 2 ? -1 : 1) * .45 / (1 + m.order * .3);
      if (m.kind === KIND.rock) s.lift.v += 55;
      if (m.kind === KIND.tier) s.lift.v += 30 + m.order * 7;
      if (m.kind === KIND.mist) s.dz.v += 30;
      if (m.kind === KIND.drift) { s.lift.v += 45; s.sway.v += .25; }
    }
    if (p.kind === KIND.bird) { g.perch = (g.perch + 1) % g.members.length; g.hopAt = time; }
    return true;
  }

  /**
   * @param {number} dt seconds
   * @param {{time:number, light:[number,number]|null, presence:number, still:boolean, lift:number, view?:[number,number], maps?:Uint8Array[], mapW?:number, mapH?:number}} input
   * presence 0..1: how much the hand (or the idle light) is with the plate. lift: the lid's own relief setting (flat ≈ 0).
   */
  function update(dt, input) {
    const {time, light, presence, still, lift} = input, t = time / 1000, body = smooth(.05, .85, lift);
    // Dwell: the light resting on one part long enough is a question; the part answers once.
    const under = light && input.maps && presence > .5 ? (input.view && birdSeen(light, input.view)) || partAt(input.maps, input.mapW, input.mapH, light[0], light[1]) : 0;
    const group = under ? parts[under - 1].group : 0;
    if (group !== dwellId) { dwellId = group; dwellSince = time; dwellFired = false; }
    else if (group && !dwellFired && time - dwellSince >= DWELL_MS) { dwellFired = true; act(under, time); }
    const speed = light && lastLight && dt > 0 ? (light[0] - lastLight[0]) / dt : 0;
    lastLight = light ? [...light] : null;

    for (const g of groups.values()) {
      const d = light ? Math.hypot(light[0] - g.centre[0], light[1] - g.centre[1]) : Infinity, r = 95 + g.radius;
      g.near = presence * Math.exp(-(d * d) / (2 * r * r));
    }
    for (const scene of scenes.values()) { const near = Math.max(...scene.map(g => g.near)); for (const g of scene) g.near = near; }
    for (const p of parts) {
      const s = state[p.index - 1], g = groups.get(p.group), i = p.index * 4;
      const d = light ? Math.hypot(light[0] - p.centre[0], light[1] - p.centre[1]) : Infinity, r = 80 + p.radius;
      const near = presence * Math.exp(-(d * d) / (2 * r * r));
      const breath = .16 + .05 * Math.sin(t * .8 + s.phase);
      let wake = Math.max(breath, near), up = g.near, tx = 0, tz = 0, sway = 0, float = 0;
      switch (p.kind) {
        case KIND.tier:
          // A tower wakes from the ground up: each storey is slower to rise than the one below (see the spring).
          wake = Math.max(breath, up);
          break;
        case KIND.pine:
          sway = (Math.sin(t * .55 + g.centre[0] * .01) * .010 + Math.sin(t * 1.3 + p.order) * .004) * (1 + p.order * .35)
            - Math.max(-1, Math.min(1, speed / 900)) * near * .05 * (1 + p.order * .3);
          break;
        case KIND.mist:
          tx = Math.sin(t * .11 + s.phase) * 7;
          // The band parts where the hand passes, and floats a little higher.
          if (light) tz = Math.sign(p.centre[1] - light[1] || 1) * near * 7;
          wake = Math.max(.3, near); float = 5 + 12 * near;
          break;
        case KIND.bird: {
          const here = g.perch === p.order, carrier = p.attach && groups.get(p.attach);
          // The bird sinks into the lacquer at one perch and rises at the other; it stands with its pine.
          wake = here ? Math.max(.8, near) : 0;
          if (carrier) up = carrier.near;
          if (here && g.hopAt !== undefined && time - g.hopAt < 900) {
            const k = (time - g.hopAt) / 900;
            sway = Math.sin(k * Math.PI * 4) * .12 * (1 - k); float = Math.sin(k * Math.PI) * 9;
          }
          break;
        }
        case KIND.rock: up = near; break;
        case KIND.water: wake = Math.max(.3, near); break;
        case KIND.drift: {
          const {to, seconds, sinks, turn, rise} = p.flow, u = still ? .5 : (t / seconds + s.phase / TAU) % 1;
          const along = sinks ? u - .5 : Math.sin(u * TAU) / 2;
          // The clock says where it is, not a spring: at the end of its course it is under the lacquer and starts again.
          s.dx.x = to[0] * along; s.dz.x = to[1] * along; s.dx.v = s.dz.v = 0; tx = s.dx.x; tz = s.dz.x;
          wake = Math.max(.65, near) * (sinks ? smooth(0, .1, u) * smooth(0, .1, 1 - u) : 1);
          sway = Math.sin(t * .31 + s.phase) * turn; float = rise * (.15 + .85 * near) + Math.sin(t * .9 + s.phase) * .6;
          break;
        }
        default: break;
      }
      const stand = (STAND_REST + (1 - STAND_REST) * up) * body;
      if (still) {
        // Motion off: the picture lies in the lid. Nothing stands, floats, travels or swings; the light still
        // moves over it and each material still answers the light.
        s.wake.x = wake; s.stand.x = 0; s.wake.v = s.stand.v = 0;
        s.dx.x = s.dz.x = s.sway.x = s.lift.x = 0; s.dx.v = s.dz.v = s.sway.v = s.lift.v = 0;
        stepSpring(s.glow, 0, 2.2, dt);
      } else {
        stepSpring(s.wake, wake, wake > s.wake.x ? 7 : 2.6, dt);   // quick to wake, about half a second to sink back
        stepSpring(s.stand, stand, (stand > s.stand.x ? 5.5 : 2.4) / (p.kind === KIND.tier ? 1 + p.order * .28 : 1), dt);
        stepSpring(s.glow, 0, 1.6, dt);
        stepSpring(s.dx, tx, 1.2, dt); stepSpring(s.dz, tz, 3, dt);
        stepDamped(s.sway, sway, 5.5, .3, dt);
        stepDamped(s.lift, float, 8, .55, dt);
      }
      a[i] = s.sway.x; a[i + 1] = Math.max(0, Math.min(1.08, s.stand.x));
      a[i + 2] = Math.max(0, Math.min(1.2, s.wake.x * (.35 + .65 * body)));
      a[i + 3] = Math.max(0, Math.min(1, s.glow.x));
      b[i] = s.dx.x; b[i + 1] = s.dz.x; b[i + 2] = Math.max(0, s.lift.x); b[i + 3] = p.groupIndex ?? 0;
    }
    // A tree is one rigid picture: its rider uses exactly the same hinge and sway.
    for (const p of parts) if (p.perch && p.order > 0) {
      const carrier = parts.find(t => t.group === p.group && t.perch && t.order === 0);
      const i=p.index*4,c=carrier.index*4;
      a[i]=a[c]; a[i+1]=a[c+1]; b[i]=b[c]; b[i+1]=b[c+1];
    }
    for (const p of parts) if (p.treeRider) {
      const carrier = parts.find(t => t.group === p.attach && t.perch);
      const i=p.index*4, c=carrier.index*4;
      a[i]=a[c]; a[i+1]=a[c+1]; b[i]=b[c]; b[i+1]=b[c+1];
    }
    for (const [p, root] of motionLinks) {
      const i = p.index * 4, c = root.index * 4;
      const sp = state[p.index - 1], sr = state[root.index - 1];
      sp.sway.x = sr.sway.x; sp.sway.v = sr.sway.v;
      sp.stand.x = sr.stand.x; sp.stand.v = sr.stand.v;
      sp.dx.x = sr.dx.x; sp.dx.v = sr.dx.v;
      sp.dz.x = sr.dz.x; sp.dz.v = sr.dz.v;
      sp.lift.x = sr.lift.x; sp.lift.v = sr.lift.v;
      a[i] = a[c]; a[i + 1] = a[c + 1];
      b[i] = b[c]; b[i + 1] = b[c + 1]; b[i + 2] = b[c + 2];
    }
    // Slot 0 is the bare ground: it only breathes with the lid.
    a[1] = 0; a[2] = .35 + .65 * body;
    return {a, b, under};
  }
  const stateOf = id => byId.has(id) ? state[parts.indexOf(byId.get(id))] : undefined;
  return {update, act, a, b, state, stateOf, groups};
}
