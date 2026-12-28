/**
 * Kyoto's Sun and Moon in plate coordinates for the shoin room's baked sky slots.
 * Pure functions reading kyoto-sky.js and ROOM.facing; no DOM or Three.js imports.
 */
import {MOON_PARTS, dayPart, moonPart, picturedMoon, picturedSun} from './kyoto-sky.js';
import {ROOM} from './room.js';

/** @typedef {import('./kyoto-sky.js').Season} Season */
/** @typedef {'dawn' | 'morning' | 'noon' | 'afternoon' | 'dusk'} DaySlot */
/** @typedef {'east' | 'south' | 'west' | 'none'} NightSlot */
/** @typedef {DaySlot | NightSlot} SkySlot */
/** @typedef {{toward: [number, number, number], azimuth: number, elevation: number}} RoomSky */

/** Radians per degree. */
const RAD_PER_DEG = Math.PI / 180;

/** Named sky slots in order matching DAY_PARTS and MOON_PARTS, plus 'none' when no Moon lights the garden. */
export const SKY_SLOTS = Object.freeze({
  day: Object.freeze(/** @type {readonly DaySlot[]} */ (['dawn', 'morning', 'noon', 'afternoon', 'dusk'])),
  night: Object.freeze(/** @type {readonly NightSlot[]} */ (['east', 'south', 'west', 'none'])),
});

/** Fallback slots used when the page's day/night toggle disagrees with Kyoto's sky, and for still captures. */
export const STEADY = Object.freeze({
  day: /** @type {DaySlot} */ ('noon'),
  night: /** @type {NightSlot} */ ('south'),
});

/** Night slot representing a moonless (below horizon or too thin) sky. */
const NO_MOON = SKY_SLOTS.night[MOON_PARTS.length];

/**
 * Converts horizontal sky angles (deg) to a plate-space unit vector toward the body.
 * Plate coordinates: window faces -z, right hand when facing the window is +x, +y is up.
 * @param {number} azimuth
 * @param {number} elevation
 * @returns {RoomSky}
 */
function toRoomSky(azimuth, elevation) {
  const azRad = (azimuth - ROOM.facing) * RAD_PER_DEG;
  const elRad = elevation * RAD_PER_DEG;
  const cosEl = Math.cos(elRad);
  return {
    toward: [cosEl * Math.sin(azRad), Math.sin(elRad), -cosEl * Math.cos(azRad)],
    azimuth,
    elevation,
  };
}

/**
 * Selects the sky slot for Unix timestamp `ms` under the page's day/night toggle.
 * The toggle wins: a mismatch with Kyoto's actual day/night returns STEADY; a moonless night returns 'none'.
 * @param {number} ms
 * @param {boolean} night
 * @returns {SkySlot}
 */
export function skySlot(ms, night) {
  const day = dayPart(ms);
  if (!night) return day === null ? STEADY.day : SKY_SLOTS.day[day];
  if (day !== null) return STEADY.night;
  const moon = moonPart(ms);
  return moon === null ? NO_MOON : SKY_SLOTS.night[moon];
}

/**
 * Returns the plate-space direction and horizontal angles for a season's sky slot, or null for 'none'.
 * @param {Season} season
 * @param {SkySlot} slot
 * @returns {RoomSky | null}
 */
export function skyOf(season, slot) {
  if (slot === NO_MOON) return null;
  const dayIdx = SKY_SLOTS.day.indexOf(/** @type {DaySlot} */ (slot));
  if (dayIdx >= 0) {
    const {azimuth, elevation} = picturedSun(season)[dayIdx];
    return toRoomSky(azimuth, elevation);
  }
  const nightIdx = SKY_SLOTS.night.indexOf(/** @type {NightSlot} */ (slot));
  if (nightIdx >= 0) {
    const {azimuth, elevation} = picturedMoon(season)[nightIdx];
    return toRoomSky(azimuth, elevation);
  }
  throw new RangeError(`Unknown sky slot: ${slot}`);
}
