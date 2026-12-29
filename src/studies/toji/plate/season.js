// The season the plates are built in. study.js sets the first one, before the renderer starts; renderer.js prepare() sets a later one
// (docs/adr/0041). null (node) and a ward the season does not change both draw the ward's own plate, which is the autumn one. What a
// season changes is in reliefs/<season>.js, fetched by loadSeason, so a visit carries only the seasons it has shown.
// The hour goes the same way: study.js sets which pictured Sun and Moon stand over Kyoto (room-sky.js), and the renderer reads them here.
import {STEADY} from './room-sky.js';

/** @typedef {import('../../../data/events/seasons').Season} Season */
/**
 * What a season does to a ward. name, pieces: another baked atlas (none: the ward's own). mats: pieces cut in other materials, the
 * form untouched; null: the piece is not there. light: the light baked over what is left where pieces of the ward's own atlas are gone (scripts/bake-light.py);
 * without it they would leave their shade on the lid.
 * @typedef {{name?: string, light?: string, pieces?: Record<string, any>, mats?: Record<string, Record<string, string> | null>}} WardSeason
 */
/** @type {Partial<Record<Season, () => Promise<{default: Record<string, WardSeason>}>>>} */
const TABLES = {
  spring: () => import('./reliefs/spring.js'), summer: () => import('./reliefs/summer.js'),
  winter: () => import('./reliefs/winter.js'),
};
/** @type {Partial<Record<Season, Record<string, WardSeason>>>} */
const loaded = {};
/** @type {Season | null} */
let season = null;
/** @param {Season | null} next */
export const setSeason = next => { season = next; };
export const currentSeason = () => season;
/** @type {import('./room-sky.js').Sky} */
let sky = STEADY;
/** @param {import('./room-sky.js').Sky} next */
export const setSky = next => { sky = next; };
export const currentSky = () => sky;
/** Fetches what a season changes; await it before a plate is built in it. @param {Season | null} [wanted] */
export async function loadSeason(wanted = season) {
  if (wanted) loaded[wanted] ??= (await TABLES[wanted]?.())?.default;
}
/** What the current season does to the ward; undefined when nothing. @param {string} ward @returns {WardSeason | undefined} */
export const wardSeason = ward => season ? loaded[season]?.[ward] : undefined;
