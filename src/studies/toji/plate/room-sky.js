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

/** The slot the page shows by either light at one moment, so the day/night button has the other one ready. @typedef {{day: SkySlot, night: SkySlot}} Sky */

/**
 * The moment the page goes by: the clock's, unless the address pins it (`?at=` an ISO time or Unix ms). null for `?at=steady`, which asks for STEADY whatever the hour (the shooting scripts).
 * @param {string} search location.search
 * @returns {number | null}
 */
export function skyMoment(search) {
  const at = new URLSearchParams(search).get('at');
  if (at === 'steady') return null;
  const pinned = at ? Number(at) || Date.parse(at) : NaN;
  return Number.isFinite(pinned) ? pinned : Date.now();
}

/** @param {number | null} ms skyMoment() @returns {Sky} */
export const skyAt = ms => ms === null ? STEADY : {day: skySlot(ms, false), night: skySlot(ms, true)};

/**
 * Whether the page opens by night: as Kyoto is at its moment, unless the address says (`?night=1` or `0`); pinned to STEADY, by night.
 * @param {string} search location.search
 */
export function opensAtNight(search) {
  const asked = new URLSearchParams(search).get('night');
  if (asked === '0' || asked === '1') return asked === '1';
  const ms = skyMoment(search);
  return ms === null || dayPart(ms) === null;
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
