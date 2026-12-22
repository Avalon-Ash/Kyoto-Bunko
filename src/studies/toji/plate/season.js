// The season the plates are drawn in. study.js sets it once, before the renderer starts; null (node, the measuring scripts) and a
// ward the season does not change both draw the ward's own plate. What a season changes is in reliefs/<season>.js, fetched by
// loadSeason, so a visit carries one season's tables and not four.

/** @typedef {import('../../../data/events/seasons').Season} Season */
/**
 * What a season does to a ward. name, pieces: another baked atlas (none: the ward's own). mats: pieces cut in other materials, the
 * form untouched; null: the piece is not there.
 * @typedef {{name?: string, pieces?: Record<string, any>, mats?: Record<string, Record<string, string> | null>}} WardSeason
 */
/** @type {Record<Season, () => Promise<{default: Record<string, WardSeason>}>>} */
const TABLES = {
  spring: () => import('./reliefs/spring.js'), summer: () => import('./reliefs/summer.js'),
  autumn: () => import('./reliefs/autumn.js'), winter: () => import('./reliefs/winter.js'),
};
/** @type {Partial<Record<Season, Record<string, WardSeason>>>} */
const loaded = {};
/** @type {Season | null} */
let season = null;
/** @param {Season | null} next */
export const setSeason = next => { season = next; };
export const currentSeason = () => season;
/** Fetches what the current season changes; await it before the first plate is built. */
export async function loadSeason() {
  const wanted = season;
  if (wanted) loaded[wanted] ??= (await TABLES[wanted]()).default;
}
/** What the current season does to the ward; undefined when nothing. @param {string} ward @returns {WardSeason | undefined} */
export const wardSeason = ward => season ? loaded[season]?.[ward] : undefined;
