// The pictures of the room round the box (scripts/bake-room.py traces them; docs/adr/0053), as addresses: ./room/<season>.<light>.<shape>.avif.
// Kept apart from ../backdrop.js, which lays them, because node's own tests read that one without Vite.

// Lazy, as in static-plate.js: nothing is requested until a picture is wanted.
const pictures = import.meta.glob('./room/*.avif', {query: '?url', import: 'default'});
/** The garden a season without pictures of its own shows. */
const STAND_IN = 'winter';

/**
 * @param {import('../../../data/events/seasons').Season | null} season
 * @param {'day' | 'night' | 'moon'} light night: the candle burns; moon: it is not lit yet
 * @param {'wide' | 'tall'} shape the box of static-layout.js ROOM_REF it covers
 * @returns {Promise<string | null>}
 */
export async function roomPicture(season, light, shape) {
  const of = name => pictures[`./room/${name}.${light}.${shape}.avif`], load = of(season) ?? of(STAND_IN);
  return load ? /** @type {string} */ (await load()) : null;
}

/** The candle's flame (scripts/bake-flame.py): the address of its pictures, and how they lie and play. */
export async function roomFlame() {
  const [{default: said}, url] = await Promise.all([import('./room/flame.json'), pictures['./room/flame.avif']()]);
  return {...said, url: /** @type {string} */ (url)};
}
