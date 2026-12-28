// The pictures of the room round the box (scripts/bake-room.py traces them; docs/adr/0053), as addresses: ./room/<season>.<light>.<slot>.<shape>.avif.
// Kept apart from ../backdrop.js, which lays them, because node's own tests read that one without Vite.

// Lazy, as in static-plate.js: nothing is requested until a picture is wanted.
const pictures = import.meta.glob('./room/*.avif', {query: '?url', import: 'default'});
const planes = import.meta.glob('./room/bare.plane.*.png', {query: '?url', import: 'default'});
/** The garden a season without pictures of its own shows. */
const STAND_IN = 'winter';

/**
 * @param {import('../../../data/events/seasons').Season | null} season
 * @param {'day' | 'night' | 'moon'} light night: the candle burns; moon: it is not lit yet
 * @param {import('./room-sky.js').SkySlot} slot where the Sun (day) or the Moon (night, moon) stands (room-sky.js)
 * @param {'wide' | 'tall'} shape the box of static-layout.js ROOM_REF it covers
 * @returns {Promise<string | null>}
 */
export async function roomPicture(season, light, slot, shape) {
  const of = name => pictures[`./room/${name}.${light}.${slot}.${shape}.avif`], load = of(season) ?? of(STAND_IN);
  return load ? /** @type {string} */ (await load()) : null;
}

/** The candle's flame (scripts/bake-flame.py): the address of its pictures, and how they lie and play. */
export async function roomFlame() {
  const [{default: said}, url] = await Promise.all([import('./room/flame.json'), pictures['./room/flame.avif']()]);
  return {...said, url: /** @type {string} */ (url)};
}

/**
 * The unlit room data for the hand's candle (scripts/bake-room.py --bare; docs/adr/0054): shared plane/finish metadata
 * plus the addresses of the layout's sRGB albedo AVIF, its lossless 8-bit plane-index PNG and its relief AVIF (numbers, not a colour).
 * @param {'wide' | 'tall'} shape
 * @returns {Promise<{bare: import('./room-hand.js').BareRoom, albedo: string, plane: string, relief: string}>}
 */
export async function roomBare(shape) {
  const [{default: bare}, albedo, plane, relief] = await Promise.all([import('./room/bare.json'), pictures[`./room/bare.albedo.${shape}.avif`](), planes[`./room/bare.plane.${shape}.png`](), pictures[`./room/bare.relief.${shape}.avif`]()]);
  return {bare: /** @type {import('./room-hand.js').BareRoom} */ (bare), albedo: /** @type {string} */ (albedo), plane: /** @type {string} */ (plane), relief: /** @type {string} */ (relief)};
}
