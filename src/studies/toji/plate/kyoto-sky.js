/**
 * Low-precision solar and lunar positions and scene-part selectors for Kyoto.
 * All timestamps are Unix milliseconds; all angles are degrees (azimuth clockwise from true north).
 * Japan observes UTC+9 year-round with no daylight saving time.
 */

/** @typedef {'winter' | 'spring' | 'summer' | 'autumn'} Season */
/** @typedef {{azimuth: number, elevation: number}} SkyAngles */
/** @typedef {{azimuth: number, elevation: number, lit: number}} MoonState */
/** @typedef {{rise: number, set: number}} Daylight */
/** @typedef {{part: number, azimuth: number, elevation: number}} PicturedPoint */
/** @typedef {readonly [number, number, number, number, number]} LunarTerm */

/** Milliseconds in one minute. */
const MS_PER_MINUTE = 60_000;
/** Milliseconds in one hour. */
const MS_PER_HOUR = 3_600_000;
/** Milliseconds in one UTC day. */
const MS_PER_DAY = 86_400_000;
/** Japan Standard Time offset from UTC (UTC+9, no DST). */
const JST_OFFSET_MS = 9 * MS_PER_HOUR;
/** Midday hour in JST used to anchor a calendar day. */
const JST_NOON_HOUR = 12;

/** Julian Date of the Unix epoch (1970-01-01T00:00:00Z). */
const UNIX_EPOCH_JD = 2_440_587.5;
/** Julian Date of the J2000.0 standard epoch (2000-01-01T12:00:00Z). */
const J2000_JD = 2_451_545.0;
/** Days per Julian century. */
const DAYS_PER_CENTURY = 36_525;
/** Offset to convert Unix ms/day directly into days since J2000.0. */
const UNIX_DAYS_TO_J2000 = UNIX_EPOCH_JD - J2000_JD;

/** Degrees in a full circle. */
const FULL_CIRCLE_DEG = 360;
/** Degrees per radian. */
const DEG_PER_RAD = 180 / Math.PI;
/** Radians per degree. */
const RAD_PER_DEG = Math.PI / 180;
/** Multiplier converting half-arc hour angle to full rise-to-set span. */
const FULL_ARC_MULTIPLIER = 2;
/** Factor computing the midpoint of two values or mapping [-1, 1] to [0, 1]. */
const HALF = 0.5;
/** Sign flip placing the pictured full Moon opposite the Sun's declination. */
const OPPOSITE_DECLINATION_SIGN = -1;

/** Earth's equatorial radius in km (IAU 1976 / WGS84) for lunar horizontal parallax. */
const EARTH_RADIUS_KM = 6378.14;
/** Geometric center altitude at upper-limb rise/set including horizon refraction (~34' + 16'). */
const HORIZON_ALT_DEG = -0.833;

/** Fixed reference year used when computing pictured seasonal arcs. */
const PICTURED_YEAR = 2027;

/** Coarse scan interval in ms for rise/set bracket search. */
const SEARCH_STEP_MS = 10 * MS_PER_MINUTE;
/** Bisection iterations; 10 min / 2^24 resolves crossings below 0.1 ms. */
const BISECTION_ITERS = 24;
/** Backward and forward search window covering any single lunar arc at Kyoto's latitude. */
const MOON_SEARCH_WINDOW_MS = 24 * MS_PER_HOUR;

/** Greenwich Mean Sidereal Time at J2000.0 in degrees (Meeus eq. 12.4). */
const GMST_J2000_DEG = 280.46061837;
/** Earth sidereal rotation rate in degrees per solar day (Meeus eq. 12.4). */
const GMST_RATE_DEG_PER_DAY = 360.98564736629;
/** Quadratic GMST precession term in degrees per century squared (Meeus eq. 12.4). */
const GMST_T2_DEG = 0.000387933;

/** Sun mean longitude at J2000.0 in degrees (USNO low-precision solar coordinates). */
const SUN_L0_DEG = 280.460;
/** Sun mean longitude rate in degrees per day (USNO). */
const SUN_L_RATE_DEG = 0.9856474;
/** Sun mean anomaly at J2000.0 in degrees (USNO). */
const SUN_G0_DEG = 357.528;
/** Sun mean anomaly rate in degrees per day (USNO). */
const SUN_G_RATE_DEG = 0.9856003;
/** First harmonic coefficient of Sun equation of center in degrees (USNO). */
const SUN_C1_DEG = 1.915;
/** Second harmonic coefficient of Sun equation of center in degrees (USNO). */
const SUN_C2_DEG = 0.020;
/** Second harmonic multiplier for Sun mean anomaly. */
const SUN_SECOND_HARMONIC = 2;

/** Mean obliquity of the ecliptic at J2000.0 in degrees (USNO). */
const OBLIQUITY_0_DEG = 23.439;
/** Secular rate of obliquity in degrees per day (USNO). */
const OBLIQUITY_RATE_DEG = -0.0000004;

/** Moon mean longitude at J2000.0 in degrees (Meeus eq. 47.1). */
const MOON_LP0_DEG = 218.3164477;
/** Moon mean longitude rate in degrees per Julian century (Meeus eq. 47.1). */
const MOON_LP_RATE_DEG = 481267.88123421;
/** Moon mean elongation at J2000.0 in degrees (Meeus eq. 47.2). */
const MOON_D0_DEG = 297.8501921;
/** Moon mean elongation rate in degrees per Julian century (Meeus eq. 47.2). */
const MOON_D_RATE_DEG = 445267.1114034;
/** Sun mean anomaly at J2000.0 in degrees for lunar arguments (Meeus eq. 47.3). */
const MOON_M0_DEG = 357.5291092;
/** Sun mean anomaly rate in degrees per Julian century (Meeus eq. 47.3). */
const MOON_M_RATE_DEG = 35999.0502909;
/** Moon mean anomaly at J2000.0 in degrees (Meeus eq. 47.4). */
const MOON_MP0_DEG = 134.9633964;
/** Moon mean anomaly rate in degrees per Julian century (Meeus eq. 47.4). */
const MOON_MP_RATE_DEG = 477198.8675055;
/** Moon argument of latitude at J2000.0 in degrees (Meeus eq. 47.5). */
const MOON_F0_DEG = 93.2720950;
/** Moon argument of latitude rate in degrees per Julian century (Meeus eq. 47.5). */
const MOON_F_RATE_DEG = 483202.0175233;

/** Mean geocentric Earth-Moon distance in km (Meeus Ch. 47). */
const MOON_MEAN_DISTANCE_KM = 385_000.56;

/**
 * Largest lunar ecliptic longitude perturbations [d, m, mp, f, deg] (Meeus Table 47.A).
 * Keeping the top 13 terms leaves residual longitude error under ~0.1 deg.
 * @type {readonly LunarTerm[]}
 */
const MOON_LON_TERMS = Object.freeze([
  [0, 0, 1, 0, 6.288774],
  [2, 0, -1, 0, 1.274027],
  [2, 0, 0, 0, 0.658314],
  [0, 0, 2, 0, 0.213618],
  [0, 1, 0, 0, -0.185116],
  [0, 0, 0, 2, -0.114332],
  [2, 0, -2, 0, 0.058793],
  [2, -1, -1, 0, 0.057066],
  [2, 0, 1, 0, 0.053322],
  [2, -1, 0, 0, 0.045758],
  [0, 1, -1, 0, -0.040923],
  [1, 0, 0, 0, -0.034720],
  [0, 1, 1, 0, -0.030383],
]);

/**
 * Largest lunar ecliptic latitude perturbations [d, m, mp, f, deg] (Meeus Table 47.B).
 * Keeping the top 8 terms leaves residual latitude error under ~0.05 deg.
 * @type {readonly LunarTerm[]}
 */
const MOON_LAT_TERMS = Object.freeze([
  [0, 0, 0, 1, 5.128122],
  [0, 0, 1, 1, 0.280602],
  [0, 0, 1, -1, 0.277693],
  [2, 0, 0, -1, 0.173237],
  [2, 0, -1, 1, 0.055413],
  [2, 0, -1, -1, 0.046271],
  [2, 0, 0, 1, 0.032573],
  [0, 0, 2, 1, 0.017198],
]);

/**
 * Largest lunar distance perturbations [d, m, mp, f, km] (Meeus Table 47.A).
 * Four terms keep horizontal parallax error below ~0.002 deg.
 * @type {readonly LunarTerm[]}
 */
const MOON_DIST_TERMS = Object.freeze([
  [0, 0, 1, 0, -20905.355],
  [2, 0, -1, 0, -3699.111],
  [2, 0, 0, 0, -2955.968],
  [0, 0, 2, 0, -569.925],
]);

/** Kyoto reference coordinates used by NAOJ ephemerides (N35°01', E135°45'). */
export const KYOTO = Object.freeze({lat: 35.0167, lon: 135.75});

/** Pictured calendar day [month, day] for each season in PICTURED_YEAR. */
export const DAYS = Object.freeze({
  winter: Object.freeze(/** @type {[number, number]} */ ([1, 20])),
  spring: Object.freeze(/** @type {[number, number]} */ ([4, 5])),
  summer: Object.freeze(/** @type {[number, number]} */ ([7, 25])),
  autumn: Object.freeze(/** @type {[number, number]} */ ([11, 22])),
});

/** Daylight fractions corresponding to the five daytime background plates. */
export const DAY_PARTS = Object.freeze([0.1, 0.3, 0.5, 0.72, 0.9]);

/** Moon-up fractions corresponding to the three moonlit background plates. */
export const MOON_PARTS = Object.freeze([0.2, 0.5, 0.8]);

/** Minimum Moon elevation in degrees required to select a moonlit plate. */
export const MOON_LOW = 3;

/** Minimum illuminated fraction (0..1) required to select a moonlit plate. */
export const MOON_THIN = 0.15;

/**
 * Wraps an angle into [0, 360).
 * @param {number} deg
 * @returns {number}
 */
function wrap360(deg) {
  return ((deg % FULL_CIRCLE_DEG) + FULL_CIRCLE_DEG) % FULL_CIRCLE_DEG;
}

/**
 * Clamps a value to [-1, 1] before inverse trig calls.
 * @param {number} value
 * @returns {number}
 */
function clampUnit(value) {
  return Math.max(-1, Math.min(1, value));
}

/**
 * Converts a Unix timestamp in ms to days since J2000.0 (UT ≈ UTC).
 * @param {number} ms
 * @returns {number}
 */
function daysSinceJ2000(ms) {
  return ms / MS_PER_DAY + UNIX_DAYS_TO_J2000;
}

/**
 * Mean obliquity of the ecliptic in degrees.
 * @param {number} d Days since J2000.0.
 * @returns {number}
 */
function obliquityDeg(d) {
  return OBLIQUITY_0_DEG + OBLIQUITY_RATE_DEG * d;
}

/**
 * Local mean sidereal time at Kyoto in degrees.
 * @param {number} d Days since J2000.0.
 * @returns {number}
 */
function localSiderealDeg(d) {
  const t = d / DAYS_PER_CENTURY;
  return wrap360(GMST_J2000_DEG + GMST_RATE_DEG_PER_DAY * d + GMST_T2_DEG * t * t + KYOTO.lon);
}

/**
 * Converts ecliptic coordinates (degrees) to equatorial coordinates (degrees).
 * @param {number} lonDeg
 * @param {number} latDeg
 * @param {number} obliqDeg
 * @returns {{raDeg: number, decDeg: number}}
 */
function eclipticToEquatorial(lonDeg, latDeg, obliqDeg) {
  const lon = lonDeg * RAD_PER_DEG;
  const lat = latDeg * RAD_PER_DEG;
  const obliq = obliqDeg * RAD_PER_DEG;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinLon = Math.sin(lon);
  const cosLon = Math.cos(lon);
  const sinObliq = Math.sin(obliq);
  const cosObliq = Math.cos(obliq);
  const y = cosLat * sinLon * cosObliq - sinLat * sinObliq;
  const x = cosLat * cosLon;
  const raDeg = wrap360(Math.atan2(y, x) * DEG_PER_RAD);
  const decDeg = Math.asin(clampUnit(sinLat * cosObliq + cosLat * sinObliq * sinLon)) * DEG_PER_RAD;
  return {raDeg, decDeg};
}

/**
 * Computes local ENU (east, north, up) unit vector from hour angle and declination.
 * Using ENU avoids quadrant ambiguity and poles of the azimuth formula.
 * @param {number} hourAngleDeg
 * @param {number} decDeg
 * @returns {{east: number, north: number, up: number}}
 */
function equatorialToEnu(hourAngleDeg, decDeg) {
  const h = hourAngleDeg * RAD_PER_DEG;
  const dec = decDeg * RAD_PER_DEG;
  const lat = KYOTO.lat * RAD_PER_DEG;
  const sinDec = Math.sin(dec);
  const cosDec = Math.cos(dec);
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const cosH = Math.cos(h);
  const sinH = Math.sin(h);
  const east = -cosDec * sinH;
  const north = sinDec * cosLat - cosDec * sinLat * cosH;
  const up = sinDec * sinLat + cosDec * cosLat * cosH;
  return {east, north, up};
}

/**
 * Converts a local ENU vector to horizontal angles (azimuth clockwise from north, elevation).
 * @param {number} east
 * @param {number} north
 * @param {number} up
 * @returns {SkyAngles}
 */
function enuToHorizontal(east, north, up) {
  const azimuth = wrap360(Math.atan2(east, north) * DEG_PER_RAD);
  const elevation = Math.atan2(up, Math.hypot(east, north)) * DEG_PER_RAD;
  return {azimuth, elevation};
}

/**
 * Computes the Sun's ecliptic longitude and equatorial coordinates.
 * @param {number} ms
 * @returns {{d: number, lonDeg: number, raDeg: number, decDeg: number}}
 */
function solarState(ms) {
  const d = daysSinceJ2000(ms);
  const meanLon = wrap360(SUN_L0_DEG + SUN_L_RATE_DEG * d);
  const meanAnomRad = wrap360(SUN_G0_DEG + SUN_G_RATE_DEG * d) * RAD_PER_DEG;
  const lonDeg = wrap360(
    meanLon +
      SUN_C1_DEG * Math.sin(meanAnomRad) +
      SUN_C2_DEG * Math.sin(SUN_SECOND_HARMONIC * meanAnomRad),
  );
  const {raDeg, decDeg} = eclipticToEquatorial(lonDeg, 0, obliquityDeg(d));
  return {d, lonDeg, raDeg, decDeg};
}

/**
 * Sums a Meeus lunar perturbation series using sin (for angles) or cos (for distance).
 * @param {readonly LunarTerm[]} terms
 * @param {number} dArg Mean elongation (rad).
 * @param {number} mArg Sun mean anomaly (rad).
 * @param {number} mpArg Moon mean anomaly (rad).
 * @param {number} fArg Argument of latitude (rad).
 * @param {(rad: number) => number} trig
 * @returns {number}
 */
function sumLunarTerms(terms, dArg, mArg, mpArg, fArg, trig) {
  let total = 0;
  for (const [kd, km, kmp, kf, coeff] of terms) {
    total += coeff * trig(kd * dArg + km * mArg + kmp * mpArg + kf * fArg);
  }
  return total;
}

/**
 * Computes UTC ms for a Kyoto calendar date/time without relying on host timezone.
 * @param {number} year
 * @param {number} month 1-indexed month.
 * @param {number} day 1-indexed day.
 * @param {number} hour
 * @param {number} minute
 * @returns {number}
 */
function jstDateMs(year, month, day, hour, minute) {
  return Date.UTC(year, month - 1, day, hour, minute) - JST_OFFSET_MS;
}

/**
 * Returns Unix ms for 00:00 JST of the Japanese calendar day containing ms.
 * @param {number} ms
 * @returns {number}
 */
function jstStartOfDay(ms) {
  const jstDayIndex = Math.floor((ms + JST_OFFSET_MS) / MS_PER_DAY);
  return jstDayIndex * MS_PER_DAY - JST_OFFSET_MS;
}

/**
 * Refines a sign-changing root inside [low, high] using bisection.
 * @param {(t: number) => number} fn
 * @param {number} low
 * @param {number} high
 * @param {boolean} rising True if fn goes from negative to non-negative.
 * @returns {number}
 */
function bisectCrossing(fn, low, high, rising) {
  let lo = low;
  let hi = high;
  for (let i = 0; i < BISECTION_ITERS; i += 1) {
    const mid = (lo + hi) * HALF;
    const fMid = fn(mid);
    if (rising ? fMid < 0 : fMid >= 0) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) * HALF;
}

/**
 * Returns the index of the entry in parts closest to value.
 * @param {number} value
 * @param {readonly number[]} parts
 * @returns {number}
 */
function nearestPartIndex(value, parts) {
  let bestIndex = 0;
  let bestDist = Math.abs(value - parts[0]);
  for (let i = 1; i < parts.length; i += 1) {
    const dist = Math.abs(value - parts[i]);
    if (dist < bestDist) {
      bestDist = dist;
      bestIndex = i;
    }
  }
  return bestIndex;
}

/**
 * Computes the Sun's geometric position in Kyoto's sky at the given timestamp.
 * @param {number} ms
 * @returns {SkyAngles}
 */
export function sunAt(ms) {
  const {d, raDeg, decDeg} = solarState(ms);
  const hourAngleDeg = localSiderealDeg(d) - raDeg;
  const {east, north, up} = equatorialToEnu(hourAngleDeg, decDeg);
  return enuToHorizontal(east, north, up);
}

/**
 * Computes the Moon's topocentric geometric position and illuminated fraction in Kyoto's sky.
 * @param {number} ms
 * @returns {MoonState}
 */
export function moonAt(ms) {
  const sun = solarState(ms);
  const d = sun.d;
  const t = d / DAYS_PER_CENTURY;

  const lpDeg = wrap360(MOON_LP0_DEG + MOON_LP_RATE_DEG * t);
  const dArg = wrap360(MOON_D0_DEG + MOON_D_RATE_DEG * t) * RAD_PER_DEG;
  const mArg = wrap360(MOON_M0_DEG + MOON_M_RATE_DEG * t) * RAD_PER_DEG;
  const mpArg = wrap360(MOON_MP0_DEG + MOON_MP_RATE_DEG * t) * RAD_PER_DEG;
  const fArg = wrap360(MOON_F0_DEG + MOON_F_RATE_DEG * t) * RAD_PER_DEG;

  const lonDeg = wrap360(lpDeg + sumLunarTerms(MOON_LON_TERMS, dArg, mArg, mpArg, fArg, Math.sin));
  const latDeg = sumLunarTerms(MOON_LAT_TERMS, dArg, mArg, mpArg, fArg, Math.sin);
  const distKm =
    MOON_MEAN_DISTANCE_KM + sumLunarTerms(MOON_DIST_TERMS, dArg, mArg, mpArg, fArg, Math.cos);

  const {raDeg, decDeg} = eclipticToEquatorial(lonDeg, latDeg, obliquityDeg(d));
  const hourAngleDeg = localSiderealDeg(d) - raDeg;
  const {east, north, up} = equatorialToEnu(hourAngleDeg, decDeg);

  // Subtract observer's radial offset (Earth radius / Moon distance) in the vertical axis.
  const sinParallax = EARTH_RADIUS_KM / distKm;
  const {azimuth, elevation} = enuToHorizontal(east, north, up - sinParallax);

  // Geocentric elongation cosine; Earth-Sun-Moon finite-distance correction is < 0.002.
  const cosElongation =
    Math.cos(latDeg * RAD_PER_DEG) * Math.cos((lonDeg - sun.lonDeg) * RAD_PER_DEG);
  const lit = (1 - cosElongation) * HALF;

  return {azimuth, elevation, lit};
}

/**
 * Finds sunrise and sunset timestamps for the Japanese calendar day containing ms.
 * @param {number} ms
 * @returns {Daylight}
 */
export function daylight(ms) {
  const start = jstStartOfDay(ms);
  const end = start + MS_PER_DAY;
  const altAboveHorizon = (/** @type {number} */ t) => sunAt(t).elevation - HORIZON_ALT_DEG;

  let rise = NaN;
  let set = NaN;
  let prevT = start;
  let prevF = altAboveHorizon(prevT);

  while (prevT < end && (Number.isNaN(rise) || Number.isNaN(set))) {
    const nextT = Math.min(end, prevT + SEARCH_STEP_MS);
    const nextF = altAboveHorizon(nextT);
    if (Number.isNaN(rise) && prevF < 0 && nextF >= 0) {
      rise = bisectCrossing(altAboveHorizon, prevT, nextT, true);
    } else if (Number.isNaN(set) && prevF >= 0 && nextF < 0) {
      set = bisectCrossing(altAboveHorizon, prevT, nextT, false);
    }
    prevT = nextT;
    prevF = nextF;
  }

  return {rise, set};
}

/**
 * Returns the nearest DAY_PARTS index during daylight, or null before sunrise / after sunset.
 * @param {number} ms
 * @returns {number | null}
 */
export function dayPart(ms) {
  const {rise, set} = daylight(ms);
  if (ms < rise || ms > set) {
    return null;
  }
  const part = (ms - rise) / (set - rise);
  return nearestPartIndex(part, DAY_PARTS);
}

/**
 * Finds the moonrise-to-moonset interval containing ms, which may span midnight.
 * @param {number} ms
 * @returns {Daylight | null}
 */
function moonArcContaining(ms) {
  const altAboveHorizon = (/** @type {number} */ t) => moonAt(t).elevation - HORIZON_ALT_DEG;
  const startF = altAboveHorizon(ms);

  let rise = NaN;
  let t1 = ms;
  let f1 = startF;
  const backLimit = ms - MOON_SEARCH_WINDOW_MS;
  while (t1 > backLimit) {
    const t0 = Math.max(backLimit, t1 - SEARCH_STEP_MS);
    const f0 = altAboveHorizon(t0);
    if (f0 < 0 && f1 >= 0) {
      rise = bisectCrossing(altAboveHorizon, t0, t1, true);
      break;
    }
    t1 = t0;
    f1 = f0;
  }

  let set = NaN;
  let t0 = ms;
  let f0 = startF;
  const forwardLimit = ms + MOON_SEARCH_WINDOW_MS;
  while (t0 < forwardLimit) {
    const t1Next = Math.min(forwardLimit, t0 + SEARCH_STEP_MS);
    const f1Next = altAboveHorizon(t1Next);
    if (f0 >= 0 && f1Next < 0) {
      set = bisectCrossing(altAboveHorizon, t0, t1Next, false);
      break;
    }
    t0 = t1Next;
    f0 = f1Next;
  }

  if (Number.isNaN(rise) || Number.isNaN(set)) {
    return null;
  }
  return {rise, set};
}

/**
 * Returns the nearest MOON_PARTS index when the Moon is bright and high enough, or null.
 * @param {number} ms
 * @returns {number | null}
 */
export function moonPart(ms) {
  const moon = moonAt(ms);
  if (moon.elevation < MOON_LOW || moon.lit < MOON_THIN) {
    return null;
  }
  const arc = moonArcContaining(ms);
  if (arc === null) {
    return null;
  }
  const part = (ms - arc.rise) / (arc.set - arc.rise);
  return nearestPartIndex(part, MOON_PARTS);
}

/**
 * Returns the five pictured Sun positions for the given season's reference day.
 * @param {Season} season
 * @returns {PicturedPoint[]}
 */
export function picturedSun(season) {
  const [month, day] = DAYS[season];
  const midday = jstDateMs(PICTURED_YEAR, month, day, JST_NOON_HOUR, 0);
  const {rise, set} = daylight(midday);
  return DAY_PARTS.map((part) => {
    const {azimuth, elevation} = sunAt(rise + (set - rise) * part);
    return {part, azimuth, elevation};
  });
}

/**
 * Returns the three pictured full-Moon positions along the arc opposite the season's Sun.
 * @param {Season} season
 * @returns {PicturedPoint[]}
 */
export function picturedMoon(season) {
  const [month, day] = DAYS[season];
  const midday = jstDateMs(PICTURED_YEAR, month, day, JST_NOON_HOUR, 0);
  const {rise, set} = daylight(midday);
  const solarNoon = (rise + set) * HALF;
  const moonDecDeg = OPPOSITE_DECLINATION_SIGN * solarState(solarNoon).decDeg;

  const latRad = KYOTO.lat * RAD_PER_DEG;
  const decRad = moonDecDeg * RAD_PER_DEG;
  const cosHalfArc = clampUnit(
    (Math.sin(HORIZON_ALT_DEG * RAD_PER_DEG) - Math.sin(latRad) * Math.sin(decRad)) /
      (Math.cos(latRad) * Math.cos(decRad)),
  );
  const halfArcDeg = Math.acos(cosHalfArc) * DEG_PER_RAD;

  return MOON_PARTS.map((part) => {
    const hourAngleDeg = (FULL_ARC_MULTIPLIER * part - 1) * halfArcDeg;
    const {east, north, up} = equatorialToEnu(hourAngleDeg, moonDecDeg);
    const {azimuth, elevation} = enuToHorizontal(east, north, up);
    return {part, azimuth, elevation};
  });
}
