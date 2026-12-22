// The season the plates are drawn in. study.js sets it once, before the renderer starts; null (node, the measuring scripts) and a
// season a ward has no pictures for both draw the ward's own plate. Imports nothing, so the page can set it without the compositions.

/** @typedef {import('../../../data/events/seasons').Season} Season */
/** @type {Season | null} */
let season = null;
/** @param {Season | null} next */
export const setSeason = next => { season = next; };
export const currentSeason = () => season;
