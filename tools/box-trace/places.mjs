// 盒上每件造形的位置與立起所需的欄位、盒身的三角形，給 sketch.py：node .shots/gold-sketch/places.mjs W_KITA winter
import {PLATES, preparePlate} from '../../src/studies/toji/plate/parts.js';
import {LID} from '../../src/studies/toji/plate/lid.js';
import {BASE_HALF, HOME_RISE, viewBox} from '../../src/studies/toji/view.js';
import {setSeason, loadSeason} from '../../src/studies/toji/plate/season.js';
import {paperExposure} from '../../src/studies/toji/plate/room-probe.js';
import {execFileSync} from 'node:child_process';
const [ward, rawSeason] = process.argv.slice(2);
/** @type {readonly ('spring' | 'summer' | 'autumn' | 'winter')[]} */
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const season = SEASONS.find(s => s === rawSeason) ?? 'autumn';
setSeason(season); await loadSeason();
const site = JSON.parse(execFileSync(process.execPath, ['scripts/relief-places.mjs', ward, season], {encoding: 'utf8', maxBuffer: 1 << 26}));
const {parts} = preparePlate(PLATES[ward]());
const pose = Object.fromEntries(parts.filter(p => p.relief).map(p => [p.id, {index: p.index, foot: p.foot, anchor: p.anchor, hinge: p.hinge}]));
const exposure = {day: paperExposure(season, false), night: paperExposure(season, true)};
console.log(JSON.stringify({...site, pose, lid: LID, rise: HOME_RISE, base: BASE_HALF, home: viewBox(1440 / 810), exposure}));
