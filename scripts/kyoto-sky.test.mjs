import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {describe, it} from 'node:test';
import {
  DAY_PARTS,
  DAYS,
  KYOTO,
  MOON_LOW,
  MOON_PARTS,
  MOON_THIN,
  dayPart,
  daylight,
  moonAt,
  moonPart,
  picturedMoon,
  picturedSun,
  sunAt,
} from '../src/studies/toji/plate/kyoto-sky.js';

/** Milliseconds in one minute. */
const MS_PER_MINUTE = 60_000;
/** Milliseconds in one hour. */
const MS_PER_HOUR = 3_600_000;
/** Japan Standard Time offset from UTC (UTC+9, no DST). */
const JST_OFFSET_MS = 9 * MS_PER_HOUR;
/** Degrees in a full circle. */
const FULL_CIRCLE_DEG = 360;
/** Half circle in degrees for wrapped angular difference. */
const HALF_CIRCLE_DEG = 180;
/** Noon hour in JST. */
const NOON_HOUR = 12;
/** Fixed reference year used by pictured seasonal days. */
const PICTURED_YEAR = 2027;
/** Tight angular/elevation tolerance for exact geometric symmetry assertions. */
const SYMMETRY_TOL_DEG = 0.001;

/** Sun reference tolerances from the brief. */
const SUN_TIME_TOL_MIN = 2;
const SUN_ANGLE_TOL_DEG = 0.3;
/** Moon reference tolerances from the brief. */
const MOON_TRANSIT_ALT_TOL_DEG = 1;
const MOON_TRANSIT_AZ_TOL_DEG = 4;
const MOON_HORIZON_EL_TOL_DEG = 1.5;
const MOON_HORIZON_AZ_TOL_DEG = 1.5;
/** The Moon's face is measured from the Earth's centre and by a short series. */
const MOON_LIT_TOL = 0.03;

/** Scan window half-width around listed transit time when finding peak solar elevation. */
const TRANSIT_SEARCH_HALF_MIN = 15;
/** Scan step in seconds when locating peak solar elevation. */
const TRANSIT_SEARCH_STEP_MS = 1000;

/**
 * Builds Unix ms from a Kyoto (JST) calendar date and time without local TZ dependence.
 * @param {number} year
 * @param {number} month 1-indexed month.
 * @param {number} day 1-indexed day.
 * @param {number} hour
 * @param {number} minute
 * @returns {number}
 */
function jstMs(year, month, day, hour, minute) {
  return Date.UTC(year, month - 1, day, hour, minute) - JST_OFFSET_MS;
}

/**
 * Parses "H:MM" into [hour, minute].
 * @param {string} hhmm
 * @returns {[number, number]}
 */
function parseClock(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return [h, m];
}

/**
 * Shortest signed-free angular distance in degrees between two azimuths.
 * @param {number} a
 * @param {number} b
 * @returns {number}
 */
function angleDiff(a, b) {
  const raw = Math.abs(a - b) % FULL_CIRCLE_DEG;
  return raw > HALF_CIRCLE_DEG ? FULL_CIRCLE_DEG - raw : raw;
}

/**
 * NAOJ Kyoto (lat 35.0167, lon 135.75) sun rise/transit/set data, read 2026-12-28.
 * Sources: https://eco.mtk.nao.ac.jp/koyomi/dni/2027/s2701.html (month swapped: s2704, s2707, s2711).
 * Columns: date, rise, riseAz, transit, transitAlt, set, setAz.
 */
const NAOJ_SUN = [
  {date: [2027, 1, 20], rise: '7:03', riseAz: 114.3, transit: '12:08', transitAlt: 34.8, set: '17:13', setAz: 245.8},
  {date: [2027, 4, 5], rise: '5:39', riseAz: 82.2, transit: '12:00', transitAlt: 60.9, set: '18:21', setAz: 278.0},
  {date: [2027, 7, 25], rise: '5:01', riseAz: 64.9, transit: '12:04', transitAlt: 74.7, set: '19:06', setAz: 294.9},
  {date: [2027, 11, 22], rise: '6:37', riseAz: 114.0, transit: '11:43', transitAlt: 35.0, set: '16:48', setAz: 245.8},
];

/**
 * NAOJ Kyoto (lat 35.0167, lon 135.75) moon rise/transit/set data, read 2026-12-28.
 * Sources: https://eco.mtk.nao.ac.jp/koyomi/dni/2027/m2701.html (month swapped: m2704, m2707, m2711).
 * Columns: date, rise, riseAz, transit, transitAlt, set, setAz (null when absent that day).
 */
const NAOJ_MOON = [
  {date: [2027, 1, 15], rise: '10:43', riseAz: 78.1, transit: '17:21', transitAlt: 66.1, set: null, setAz: null},
  {date: [2027, 4, 13], rise: '10:04', riseAz: 57.9, transit: '17:40', transitAlt: 80.1, set: '0:18', setAz: 303.1},
  {date: [2027, 4, 20], rise: '18:03', riseAz: 106.5, transit: '23:33', transitAlt: 39.8, set: '4:26', setAz: 257.5},
  {date: [2027, 7, 25], rise: '22:14', riseAz: 75.8, transit: '4:15', transitAlt: 62.4, set: '10:51', setAz: 281.1},
  {date: [2027, 11, 22], rise: '0:10', riseAz: 82.4, transit: '6:38', transitAlt: 59.3, set: '12:58', setAz: 273.6},
];

/**
 * NAOJ phases of the Moon (JST), read 2026-12-28, and how much of its face is lit at each.
 * Source: https://eco.mtk.nao.ac.jp/koyomi/yoko/2027/rekiyou273.html.
 */
const NAOJ_PHASES = [
  {phase: 'new', at: [2027, 1, 8, 5, 24], lit: 0},
  {phase: 'first quarter', at: [2027, 1, 16, 5, 35], lit: 0.5},
  {phase: 'full', at: [2027, 1, 22, 21, 17], lit: 1},
  {phase: 'last quarter', at: [2027, 1, 29, 19, 55], lit: 0.5},
  {phase: 'first quarter', at: [2027, 4, 14, 7, 57], lit: 0.5},
  {phase: 'full', at: [2027, 4, 21, 7, 27], lit: 1},
];

describe('kyoto-sky constants', () => {
  it('exports the specified coordinates, dates, parts, and thresholds', () => {
    assert.deepEqual(KYOTO, {lat: 35.0167, lon: 135.75});
    assert.deepEqual(DAYS, {
      winter: [1, 20],
      spring: [4, 5],
      summer: [7, 25],
      autumn: [11, 22],
    });
    assert.deepEqual(DAY_PARTS, [0.1, 0.3, 0.5, 0.72, 0.9]);
    assert.deepEqual(MOON_PARTS, [0.2, 0.5, 0.8]);
    assert.equal(MOON_LOW, 3);
    assert.equal(MOON_THIN, 0.15);
  });
});

describe('sun against NAOJ 2027 Kyoto tables', () => {
  for (const row of NAOJ_SUN) {
    const [y, m, d] = row.date;
    const label = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

    it(`matches rise, transit, and set on ${label}`, () => {
      const {rise, set} = daylight(jstMs(y, m, d, NOON_HOUR, 0));
      const [rh, rm] = parseClock(row.rise);
      const [th, tm] = parseClock(row.transit);
      const [sh, sm] = parseClock(row.set);
      const expectedRise = jstMs(y, m, d, rh, rm);
      const expectedTransit = jstMs(y, m, d, th, tm);
      const expectedSet = jstMs(y, m, d, sh, sm);

      const riseMinDiff = Math.abs(rise - expectedRise) / MS_PER_MINUTE;
      const setMinDiff = Math.abs(set - expectedSet) / MS_PER_MINUTE;
      assert.ok(riseMinDiff <= SUN_TIME_TOL_MIN, `rise time diff ${riseMinDiff.toFixed(2)} min`);
      assert.ok(setMinDiff <= SUN_TIME_TOL_MIN, `set time diff ${setMinDiff.toFixed(2)} min`);

      const riseAzDiff = angleDiff(sunAt(rise).azimuth, row.riseAz);
      const setAzDiff = angleDiff(sunAt(set).azimuth, row.setAz);
      assert.ok(riseAzDiff <= SUN_ANGLE_TOL_DEG, `rise az diff ${riseAzDiff.toFixed(3)} deg`);
      assert.ok(setAzDiff <= SUN_ANGLE_TOL_DEG, `set az diff ${setAzDiff.toFixed(3)} deg`);

      let peakMs = expectedTransit;
      let peakEl = -Infinity;
      const start = expectedTransit - TRANSIT_SEARCH_HALF_MIN * MS_PER_MINUTE;
      const end = expectedTransit + TRANSIT_SEARCH_HALF_MIN * MS_PER_MINUTE;
      for (let t = start; t <= end; t += TRANSIT_SEARCH_STEP_MS) {
        const {elevation} = sunAt(t);
        if (elevation > peakEl) {
          peakEl = elevation;
          peakMs = t;
        }
      }
      const transitMinDiff = Math.abs(peakMs - expectedTransit) / MS_PER_MINUTE;
      const transitAltDiff = Math.abs(peakEl - row.transitAlt);
      const transitAzDiff = angleDiff(sunAt(peakMs).azimuth, HALF_CIRCLE_DEG);
      assert.ok(
        transitMinDiff <= SUN_TIME_TOL_MIN,
        `transit time diff ${transitMinDiff.toFixed(2)} min`,
      );
      assert.ok(
        transitAltDiff <= SUN_ANGLE_TOL_DEG,
        `transit alt diff ${transitAltDiff.toFixed(3)} deg`,
      );
      assert.ok(
        transitAzDiff <= SUN_ANGLE_TOL_DEG,
        `transit az diff ${transitAzDiff.toFixed(3)} deg`,
      );
    });
  }
});

describe('moon against NAOJ 2027 Kyoto tables', () => {
  for (const row of NAOJ_MOON) {
    const [y, m, d] = row.date;
    const label = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

    it(`matches rise, transit, and set on ${label}`, () => {
      const [rh, rm] = parseClock(row.rise);
      const riseMoon = moonAt(jstMs(y, m, d, rh, rm));
      const riseAzDiff = angleDiff(riseMoon.azimuth, row.riseAz);
      assert.ok(
        Math.abs(riseMoon.elevation) <= MOON_HORIZON_EL_TOL_DEG,
        `rise elevation ${riseMoon.elevation.toFixed(3)} deg`,
      );
      assert.ok(riseAzDiff <= MOON_HORIZON_AZ_TOL_DEG, `rise az diff ${riseAzDiff.toFixed(3)} deg`);

      const [th, tm] = parseClock(row.transit);
      const transitMoon = moonAt(jstMs(y, m, d, th, tm));
      const altDiff = Math.abs(transitMoon.elevation - row.transitAlt);
      const azDiffFromMeridian = Math.min(
        angleDiff(transitMoon.azimuth, HALF_CIRCLE_DEG),
        angleDiff(transitMoon.azimuth, 0),
      );
      assert.ok(altDiff <= MOON_TRANSIT_ALT_TOL_DEG, `transit alt diff ${altDiff.toFixed(3)} deg`);
      assert.ok(
        azDiffFromMeridian <= MOON_TRANSIT_AZ_TOL_DEG,
        `transit az diff from 0/180 ${azDiffFromMeridian.toFixed(3)} deg (got ${transitMoon.azimuth.toFixed(2)})`,
      );

      if (row.set !== null && row.setAz !== null) {
        const [sh, sm] = parseClock(row.set);
        const setMoon = moonAt(jstMs(y, m, d, sh, sm));
        const setAzDiff = angleDiff(setMoon.azimuth, row.setAz);
        assert.ok(
          Math.abs(setMoon.elevation) <= MOON_HORIZON_EL_TOL_DEG,
          `set elevation ${setMoon.elevation.toFixed(3)} deg`,
        );
        assert.ok(setAzDiff <= MOON_HORIZON_AZ_TOL_DEG, `set az diff ${setAzDiff.toFixed(3)} deg`);
      }
    });
  }

  for (const {phase, at, lit} of NAOJ_PHASES) {
    const [y, m, d, hour, minute] = at;
    it(`is lit as the ${phase} moon of ${y}-${m}-${d} should be`, () => {
      const actual = moonAt(jstMs(y, m, d, hour, minute)).lit;
      assert.ok(Math.abs(actual - lit) <= MOON_LIT_TOL, `lit ${actual.toFixed(4)}, expected ${lit}`);
    });
  }
});

describe('dayPart and moonPart selectors', () => {
  it('maps dayPart boundaries accurately across seasonal days', () => {
    for (const [month, day] of Object.values(DAYS)) {
      const midday = jstMs(PICTURED_YEAR, month, day, NOON_HOUR, 0);
      const {rise, set} = daylight(midday);
      assert.equal(dayPart(rise - MS_PER_MINUTE), null);
      assert.equal(dayPart(rise + MS_PER_MINUTE), 0);
      assert.equal(dayPart(midday), 2);
      assert.equal(dayPart(set - MS_PER_MINUTE), 4);
      assert.equal(dayPart(set + MS_PER_MINUTE), null);
    }
  });

  it('does not jump back to the first slot when a full-Moon arc crosses midnight', () => {
    const start = jstMs(2027, 4, 20, 20, 0);
    const end = jstMs(2027, 4, 21, 3, 0);
    const sampleStepMs = 15 * MS_PER_MINUTE;
    let prev = -1;
    let sawMidnightTransition = false;
    const midnight = jstMs(2027, 4, 21, 0, 0);

    for (let t = start; t <= end; t += sampleStepMs) {
      const part = moonPart(t);
      assert.notEqual(part, null, `expected visible Moon at ${new Date(t).toISOString()}`);
      assert.ok(part >= prev, `moonPart jumped backward from ${prev} to ${part}`);
      if (t >= midnight && prev >= 1) {
        sawMidnightTransition = true;
      }
      prev = part;
    }

    assert.ok(sawMidnightTransition, 'test did not span midnight while Moon was past slot 0');
    assert.equal(moonPart(jstMs(2027, 4, 20, 23, 50)), moonPart(jstMs(2027, 4, 21, 0, 10)));
  });

  it('returns null around new Moon and when Moon elevation is below MOON_LOW', () => {
    const newMoonStart = jstMs(2027, 1, 7, 0, 0);
    const newMoonEnd = jstMs(2027, 1, 9, 23, 0);
    for (let t = newMoonStart; t <= newMoonEnd; t += MS_PER_HOUR) {
      assert.equal(moonPart(t), null);
    }

    const justAfterRise = jstMs(2027, 4, 20, 18, 10);
    assert.ok(moonAt(justAfterRise).elevation < MOON_LOW);
    assert.equal(moonPart(justAfterRise), null);
  });
});

describe('pictured arcs and timezone independence', () => {
  it('returns five sun points and three symmetric opposite-declination moon points per season', () => {
    const seasons = /** @type {const} */ (['winter', 'spring', 'summer', 'autumn']);
    for (const season of seasons) {
      const sunPoints = picturedSun(season);
      assert.equal(sunPoints.length, DAY_PARTS.length);
      sunPoints.forEach((pt, idx) => {
        assert.equal(pt.part, DAY_PARTS[idx]);
        assert.ok(pt.elevation > 0);
        if (idx > 0) {
          assert.ok(pt.azimuth > sunPoints[idx - 1].azimuth);
        }
      });

      const moonPoints = picturedMoon(season);
      assert.equal(moonPoints.length, MOON_PARTS.length);
      moonPoints.forEach((pt, idx) => {
        assert.equal(pt.part, MOON_PARTS[idx]);
        assert.ok(pt.elevation > 0);
      });
      assert.ok(angleDiff(moonPoints[1].azimuth, HALF_CIRCLE_DEG) < SYMMETRY_TOL_DEG);
      assert.ok(Math.abs(moonPoints[0].elevation - moonPoints[2].elevation) < SYMMETRY_TOL_DEG);
    }

    assert.ok(picturedMoon('winter')[1].elevation > picturedMoon('summer')[1].elevation);
  });

  it('produces identical results across different host timezones', () => {
    const moduleUrl = new URL('../src/studies/toji/plate/kyoto-sky.js', import.meta.url).href;
    const probeMs = Date.UTC(2027, 0, 20, 3, 0);
    const probeNightMs = Date.UTC(2027, 3, 20, 15, 30);
    const script = [
      `import {daylight, dayPart, moonPart, sunAt, moonAt, picturedSun, picturedMoon} from ${JSON.stringify(moduleUrl)};`,
      `console.log(JSON.stringify({`,
      `  daylight: daylight(${probeMs}),`,
      `  dayPart: dayPart(${probeMs}),`,
      `  moonPart: moonPart(${probeNightMs}),`,
      `  sun: sunAt(${probeMs}),`,
      `  moon: moonAt(${probeNightMs}),`,
      `  picturedSun: picturedSun('winter'),`,
      `  picturedMoon: picturedMoon('winter'),`,
      `}));`,
    ].join('\n');

    const runWithTz = (/** @type {string} */ tz) =>
      execFileSync(process.execPath, ['--input-type=module', '-e', script], {
        env: {...process.env, TZ: tz},
        encoding: 'utf8',
      });

    const utcOut = runWithTz('UTC');
    const nyOut = runWithTz('America/New_York');
    const tokyoOut = runWithTz('Asia/Tokyo');
    assert.equal(nyOut, utcOut);
    assert.equal(tokyoOut, utcOut);
  });
});
