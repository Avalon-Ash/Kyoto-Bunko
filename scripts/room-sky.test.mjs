import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {DAY_PARTS, DAYS, MOON_LOW, MOON_PARTS, daylight, moonAt} from '../src/studies/toji/plate/kyoto-sky.js';
import {ROOM} from '../src/studies/toji/plate/room.js';
import {SKY_SLOTS, STEADY, skyOf, skySlot} from '../src/studies/toji/plate/room-sky.js';

/** Milliseconds in one minute. */
const MS_PER_MINUTE = 60_000;
/** Milliseconds in one hour. */
const MS_PER_HOUR = 3_600_000;
/** Japan Standard Time offset from UTC (UTC+9, no DST). */
const JST_OFFSET_MS = 9 * MS_PER_HOUR;
/** Degrees in a full circle. */
const FULL_CIRCLE_DEG = 360;
/** Half circle in degrees. */
const HALF_CIRCLE_DEG = 180;
/** Allowed difference in degrees for seasonal noon checks. */
const NOON_TOL_DEG = 1;
/** Tolerance for unit-vector length checks. */
const UNIT_TOL = 1e-12;

/** Expected solar noon elevation (deg) per season in Kyoto. */
const NOON_ELEVATION_DEG = {winter: 35, spring: 61, summer: 75, autumn: 35};
/** All four seasons. */
const SEASONS = /** @type {const} */ (['winter', 'spring', 'summer', 'autumn']);

/**
 * Builds Unix ms from a Kyoto (JST) calendar date and time.
 * @param {number} year
 * @param {number} month
 * @param {number} day
 * @param {number} hour
 * @param {number} minute
 * @returns {number}
 */
function jstMs(year, month, day, hour, minute) {
  return Date.UTC(year, month - 1, day, hour, minute) - JST_OFFSET_MS;
}

/**
 * Shortest angular distance in degrees between two azimuths.
 * @param {number} a
 * @param {number} b
 * @returns {number}
 */
function angleDiff(a, b) {
  const raw = Math.abs(a - b) % FULL_CIRCLE_DEG;
  return raw > HALF_CIRCLE_DEG ? FULL_CIRCLE_DEG - raw : raw;
}

describe('room-sky slot tables', () => {
  it('matches kyoto-sky DAY_PARTS and MOON_PARTS lengths and ROOM.facing', () => {
    assert.equal(ROOM.facing, 225);
    assert.ok(!('sun' in ROOM), 'ROOM.sun was replaced by ROOM.facing and room-sky.js');
    assert.equal(SKY_SLOTS.day.length, DAY_PARTS.length);
    assert.equal(SKY_SLOTS.night.length, MOON_PARTS.length + 1);
    assert.equal(SKY_SLOTS.night.at(-1), 'none');
    assert.ok(SKY_SLOTS.day.includes(STEADY.day));
    assert.ok(SKY_SLOTS.night.includes(STEADY.night));
  });
});

describe('skyOf', () => {
  it('places seasonal noon due south at expected Kyoto elevations with unit vectors', () => {
    for (const season of SEASONS) {
      const noon = skyOf(season, 'noon');
      assert.ok(noon !== null);
      assert.ok(angleDiff(noon.azimuth, HALF_CIRCLE_DEG) <= NOON_TOL_DEG, `${season} az ${noon.azimuth}`);
      assert.ok(
        Math.abs(noon.elevation - NOON_ELEVATION_DEG[season]) <= NOON_TOL_DEG,
        `${season} el ${noon.elevation}`,
      );
      const [x, y, z] = noon.toward;
      assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < UNIT_TOL, `${season} toward is not unit`);
      // Window faces 225 deg (SW), so due south (180 deg) is 45 deg left of straight out: x < 0, z < 0.
      assert.ok(x < 0 && y > 0 && z < 0, `${season} noon toward=${noon.toward}`);
    }
  });

  it('places the afternoon sun outside the window (z < 0) in every season', () => {
    for (const season of SEASONS) {
      const afternoon = skyOf(season, 'afternoon');
      assert.ok(afternoon !== null);
      assert.ok(afternoon.toward[2] < 0, `${season} afternoon z=${afternoon.toward[2]}`);
    }
  });

  it('places spring and summer dawn behind the house (z > 0)', () => {
    for (const season of /** @type {const} */ (['spring', 'summer'])) {
      const dawn = skyOf(season, 'dawn');
      assert.ok(dawn !== null);
      assert.ok(dawn.toward[2] > 0, `${season} dawn z=${dawn.toward[2]}`);
    }
  });

  it('returns null for none and valid unit vectors for every other slot', () => {
    for (const season of SEASONS) {
      assert.equal(skyOf(season, 'none'), null);
      for (const slot of [...SKY_SLOTS.day, ...SKY_SLOTS.night.slice(0, -1)]) {
        const sky = skyOf(season, slot);
        assert.ok(sky !== null, `${season}.${slot}`);
        assert.ok(Math.abs(Math.hypot(...sky.toward) - 1) < UNIT_TOL, `${season}.${slot} unit`);
        assert.ok(sky.elevation > 0, `${season}.${slot} elevation`);
      }
    }
    assert.throws(() => Reflect.apply(skyOf, null, ['winter', 'midnight']), RangeError);
  });
});

describe('skySlot', () => {
  it('returns STEADY when the day/night toggle disagrees with Kyoto time', () => {
    // Midday in Kyoto while toggle is set to night: must return STEADY.night ('south').
    const winterNoon = jstMs(2027, 1, 20, 12, 0);
    assert.equal(skySlot(winterNoon, true), STEADY.night);

    // Afternoon with a bright gibbous Moon already above the horizon (2027-01-15 15:00 JST) while toggled to night:
    // still daytime in Kyoto, so toggle mismatch must still return STEADY.night.
    const dayWithBrightMoon = jstMs(2027, 1, 15, 15, 0);
    assert.ok(moonAt(dayWithBrightMoon).elevation > MOON_LOW);
    assert.equal(skySlot(dayWithBrightMoon, true), STEADY.night);

    // Midnight in Kyoto while toggle is set to day: must return STEADY.day ('noon').
    const winterMidnight = jstMs(2027, 1, 20, 0, 0);
    assert.equal(skySlot(winterMidnight, false), STEADY.day);
  });

  it('returns none on a moonless night and east/south/west when the Moon is up', () => {
    // New Moon night (2027-01-08 22:00 JST).
    assert.equal(skySlot(jstMs(2027, 1, 8, 22, 0), true), 'none');
    // Check a night timestamp when Moon is below the horizon: 2027-01-15 02:00 JST (moonrise is 10:43).
    assert.equal(skySlot(jstMs(2027, 1, 15, 2, 0), true), 'none');

    // Full Moon arc on 2027-04-20/21 (rise 18:03, transit 23:33, set 04:26): east, south, west.
    assert.equal(skySlot(jstMs(2027, 4, 20, 20, 0), true), 'east');
    assert.equal(skySlot(jstMs(2027, 4, 20, 23, 30), true), 'south');
    assert.equal(skySlot(jstMs(2027, 4, 21, 2, 30), true), 'west');
  });

  it('maps Kyoto daytime across all five day slots', () => {
    const [month, day] = DAYS.winter;
    const {rise, set} = daylight(jstMs(2027, month, day, 12, 0));
    const span = set - rise;
    DAY_PARTS.forEach((part, idx) => {
      assert.equal(skySlot(rise + span * part, false), SKY_SLOTS.day[idx]);
    });
    assert.equal(skySlot(rise - MS_PER_MINUTE, false), STEADY.day);
    assert.equal(skySlot(set + MS_PER_MINUTE, false), STEADY.day);
  });
});
