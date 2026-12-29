// 盒上每件造形的位置與立起所需的欄位、盒身的三角形，給 trace.py：node tools/box-trace/places.mjs W_KITA autumn
import {PLATES, preparePlate} from '../../src/studies/toji/plate/parts.js';
import {LID} from '../../src/studies/toji/plate/lid.js';
import {BASE_HALF, HOME_RISE, viewBox} from '../../src/studies/toji/view.js';
import {setSeason, loadSeason} from '../../src/studies/toji/plate/season.js';
import {lookOf} from '../../src/studies/toji/plate/mat.js';
import {agedSpec, BOX_MATERIALS, sliceBox} from '../../src/studies/toji/plate/three-pack.js';
import {BOX_INSIDE, buildBox, PART} from '../../src/studies/toji/plate/box.js';
import {AGE_DEFAULT} from '../../src/studies/toji/plate/age.js';
import {SKY_SLOTS, STEADY} from '../../src/studies/toji/plate/room-sky.js';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const [ward, rawSeason] = process.argv.slice(2);
/** @type {readonly ('spring' | 'summer' | 'autumn' | 'winter')[]} */
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const season = SEASONS.find(s => s === rawSeason) ?? 'autumn';
setSeason(season); await loadSeason();
const site = JSON.parse(execFileSync(process.execPath, ['scripts/relief-places.mjs', ward, season], {encoding: 'utf8', maxBuffer: 1 << 26}));
const {parts} = preparePlate(PLATES[ward]());
const pose = Object.fromEntries(parts.filter(p => p.relief).map(p => [p.id, {index: p.index, foot: p.foot, anchor: p.anchor, hinge: p.hinge}]));
/** Powder drawn flush on the lid: how much of its light a mirror's, and how wide (mat.js: grains face every way). */
const powder = Object.fromEntries(parts.filter(p => p.relief?.powder).map(p => { const {metalness, scatter, roughness} = lookOf(p.mat).mesh; return [p.id, {metal: metalness * (1 - scatter), rough: roughness}]; }));
const {calibration} = JSON.parse(readFileSync(new URL('../../src/studies/toji/plate/room/box/box.json', import.meta.url), 'utf8'));
/** @type {readonly ('day' | 'night')[]} */
const LIGHTS = ['day', 'night'];
/** By the name trace.py and live.mjs take: "day.dusk"; "day" and "night" alone are the steady ones. */
const shown = key => Object.fromEntries(LIGHTS.flatMap(light => [[light, STEADY[light]], ...SKY_SLOTS[light].map(slot => [`${light}.${slot}`, slot])].map(([name, slot]) => [name, calibration[season][light][slot]?.[key]])));
/** The gold fittings at the age the page shows them. */
const shell = site.shell.map(s => { const {color, roughness} = agedSpec(Object.values(BOX_MATERIALS).find(m => m.name === s.name), AGE_DEFAULT); return {...s, color, roughness}; });
/** The box standing open, by material: the body and all that lies in it, and the lid where it hangs meanwhile, which keeps the sun off (lid: true). */
const box = buildBox(), away = [0, LID.open.lift, -LID.open.slide];
const inside = [true, false].flatMap(lid => [...sliceBox(box.data, 0, box.total)].map(([id, {position, part}]) => {
  const {name, color, roughness, metalness, clearcoat, clearcoatRoughness} = agedSpec(BOX_MATERIALS[id] ?? Object.values(BOX_MATERIALS).find(m => m.nashijiSide), AGE_DEFAULT);
  return {lid, name, color, roughness, metalness, clearcoat, clearcoatRoughness, at: Array.from(position).map((v, i) => v + (lid ? away[i % 3] : 0)).filter((_, i) => (part[Math.floor(i / 3)] === PART.lid) === lid)};
})).filter(({at}) => at.length);
console.log(JSON.stringify({...site, shell, inside, within: BOX_INSIDE, pose, powder, lid: LID, rise: HOME_RISE, base: BASE_HALF, home: viewBox(1440 / 810), exposure: shown('exposure'), white: shown('white')}));
