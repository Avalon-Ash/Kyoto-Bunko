// What the site owns of the room, as JSON for scripts/bake-room.py: node scripts/room-places.mjs
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {viewBox} from '../src/studies/toji/view.js';
import {ROOM_HEAD, ROOM_REF} from '../src/studies/toji/plate/static-layout.js';
import {ROOM, SHOIN} from '../src/studies/toji/plate/room.js';
import {ROOM_ENV, roomEnvScale} from '../src/studies/toji/plate/room-env.js';
import {EYE, TARGET} from '../src/studies/toji/plate/camera.js';
import {BOX_WALLS, PAPER_Y} from '../src/studies/toji/plate/box.js';

const css = readFileSync(new URL('../src/theme.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
/** A custom property as written in the rule whose selector holds `selector` and which sets it. */
function property(selector, name) {
  for (const [, sel, body] of rules) {
    const found = sel.includes(selector) && body.match(new RegExp(`${name}:\\s*([^;]+);`));
    if (found) return found[1].trim();
  }
  throw new Error(`theme.css: no ${name} under ${selector}`);
}
/** The sheet as the page shows it (theme.css --washi-*): its colour, and the fibre tile (public/) over it at this strength. */
const sheet = theme => ({color: property(`.backdrop[data-theme="${theme}"]`, '--washi-centre'), fibre: Number(property(`.backdrop[data-theme="${theme}"]`, '--washi-stage-strength'))});

// What is shared by the bake and its tests.
// scripts/room/<name>.obj: the models every season's pictures are traced from, and what a season adds. A season's digest counts its own
// only, so a model new to one season does not call for the others to be traced again.
const MODELS = ['lantern', 'shokudai', 'stones'];
const SEASON_MODELS = {winter: [], spring: [], summer: [], autumn: ['chozubachi']};
const LID_MM = 400; // the lid as a real box is this wide
const FOOT_RIM_MM = 6; // the candlestick's foot is widest within this of the desk (scripts/room/shokudai.obj, chamfered underneath)

const paper = {day: sheet('day'), night: sheet('night'), tile: property(':root', '--washi-fibre').match(/url\("\/?([^"]+)"\)/)[1]};
const env = {...ROOM_ENV, scale: roomEnvScale()};
const made = {eye: EYE, target: TARGET, ref: ROOM_REF, shoin: SHOIN, env, paperY: PAPER_Y, lidWidth: 2 * BOX_WALLS.lid.halfW, lidMm: LID_MM, footRimMm: FOOT_RIM_MM, paper};

/** A digest of all that the pictures are traced from, and of nothing that leaves them as they are. */
function digest(season) {
  const {keyDir, key, amb, candle, window, sky, direct, shadow} = ROOM;
  const inputs = {
    ...made, env: {day: env.gain.day, scale: env.scale, fill: env.fill},
    room: {keyDir, key, amb, candle: {at: candle.at, color: candle.color, flame: candle.flame}, window: {sharp: window.edge.sharp, gain: window.gain.sharp}, sky,
      ambient: direct.ambient.day.intensity, sun: direct.key.day.intensity, share: shadow.night.sky},
  };
  const hash = createHash('sha256').update(JSON.stringify(inputs));
  hash.update(readFileSync(new URL(`../public/${paper.tile}`, import.meta.url)));
  for (const name of [...MODELS, ...SEASON_MODELS[season]]) hash.update(name).update(readFileSync(new URL(`./room/${name}.obj`, import.meta.url), 'utf8').replaceAll('\r\n', '\n'));
  return hash.digest('hex').slice(0, 16);
}

console.log(JSON.stringify({
  ...made, room: ROOM, digests: Object.fromEntries(Object.keys(SEASON_MODELS).map(season => [season, digest(season)])), models: [...MODELS, ...new Set(Object.values(SEASON_MODELS).flat())],
  desktop: viewBox(1440 / (900 - ROOM_HEAD.head)), // the home view of the stage of a 1440x900 desktop, under the head at its highest: the lantern is composed for it
}));
