// What the site owns of the room, as JSON for scripts/bake-room.py: node scripts/room-places.mjs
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

console.log(JSON.stringify({
  desktop: viewBox(1440 / (900 - ROOM_HEAD.head)), // the home view of the stage of a 1440x900 desktop, under the head at its highest: the lantern is composed for it
  eye: EYE, target: TARGET, ref: ROOM_REF, shoin: SHOIN, room: ROOM, env: {...ROOM_ENV, scale: roomEnvScale()},
  paperY: PAPER_Y, lidWidth: 2 * BOX_WALLS.lid.halfW,
  paper: {day: sheet('day'), night: sheet('night'), tile: property(':root', '--washi-fibre').match(/url\("\/?([^"]+)"\)/)[1]},
}));
