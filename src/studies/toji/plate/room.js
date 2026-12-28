// The room the box sits in: where the window is, how wide and bright it reads, the sky above, and the colours of its light by
// day and by night. The one place these are written (docs/adr/0028): the lid's shader, the pieces' shader and the environment
// map (room-env.js) all read this table. Imports nothing, so node:test and the shooting scripts can read it.
//
// The lid's colours (key, amb) are written as the lid's shader uses them: it does its own tone and colour-space handling, so
// they are not comparable with `direct`, which three.js treats as sRGB light colours under NeutralToneMapping.

export const ROOM = {
  /** Toward the window (the key light), in plate space; not normalised (normalize() it, as three-renderer.js does). */
  keyDir: [-.5, .78, .22],
  /** The sun, by day, out over the garden, so it comes in at the open window (the user's choice of 2026-12-28). toward: x, z over the ground toward it, 50 degrees to the left of straight out: nearer the middle the lacquered desk throws it straight at the eye and shows no wood. high: degrees up, by season: under the eaves the winter's reaches across the desk, the summer's not at all. The high shoji at keyDir is lit by it from outside. */
  sun: {toward: [-.77, -.64], high: {winter: 28, spring: 55, summer: 75, autumn: 34}},
  /** The window's light and that of the rest of the room, as the lid's shader mixes them by uNight. By night: the moon through the same paper, and what the walls give back of the candle, a little warm. Dimmer than this, the raised gold (which shows the room it mirrors) falls below the ground it stands on. */
  key: {day: [1, .95, .86], night: [.36, .38, .44]},
  amb: {day: [1, .96, .90], night: [.33, .29, .28]},
  /**
   * By night the light that shapes things is one wax candle. It stands on the sheet by the box's far left corner, low enough for a wide page to
   * show its flame under the header (the user's choice of 2026-12-25; before that it stood higher and further off, out of the wide page). It is
   * across the lid from the viewer, toward where the lid would mirror it to the eye, so the gold catches it and the walls toward us sink; from the
   * near side a flake would have to tip 56 degrees to do that, and the ground is only lit (docs/plans/2026-12-25-paper-and-light.md).
   * at: where its flame's light comes from as a whole (31 mm over the wax, scripts/candle-flame.py), plate units from the middle of the lid's top. color: linear, its brightest channel 1: soot at some 1880 K, white balanced as a photograph of a natsume by a warosoku is (a camera set to about 2300 K). lid, pieces: how bright it is at the
   * middle of the lid, in the units of `key` and of `direct.key`; it falls off as the square of the distance, so the near corner has several
   * times what the far one has. flame: half its size, which is how soft its shadows are. moon: the share of the room's own light (key and amb
   * by night) that is there before it is lit.
   */
  candle: {at: [-458, 219, -256], color: [1, .68, .36], lid: 2.2, pieces: 9, flame: 26, moon: .18},
  /**
   * The window as the lid mirrors it: a smoothstep on dot(reflected ray, keyDir) from `edge` to 1, times `gain`.
   * `sharp` is a mirror-smooth surface, `rough` a fully rough one; the shader mixes between them by roughness.
   */
  window: {edge: {sharp: .74, rough: .15}, gain: {sharp: 1.15, rough: .5}},
  /**
   * The sky above the box: amb × (floor + zenith × up²). up is a smoothstep of the ray's height from `horizon` (a little
   * below level: the room's light reaches under the horizon) to straight up.
   */
  sky: {floor: .04, zenith: .30, horizon: -.35},
  /**
   * The lights three.js shines on the pieces (the ambient and the key DirectionalLight), by day and by night. A second set
   * of "the room's light colours" beside key/amb above, with other values: kept as found, to be unified in a later round
   * (docs/plans/2026-11-28-room.md Q2, the user's answer of 2026-11-27).
   */
  direct: {
    ambient: {day: {color: '#fff4e0', intensity: .55}, night: {color: '#c8ab8c', intensity: 1.2}},
    key: {day: {color: '#fff0d6', intensity: 3.4}}, // by night: candle
  },
  /**
   * The visitor's lamp, over the point the hand is at. `height`: above the lid. It is a lantern with a size, not a point: its light falls
   * off as 1 / (1 + d² / spread), on the lid (mSetLight) and on the pieces (room-env.js patchRoomTint) alike, so a roof standing up into it
   * does not burn out. `glow`: what three.js shines on a piece right at it, in the units of direct.key: by day under the key's, or polished
   * gold passes the tone curve's shoulder and pales. rest: the share of it that stays when the hand is away.
   * front: where it hangs for the pieces, in heights toward the viewer from over the point. The lid takes it from across (-1), where it mirrors it
   * at the hand; by night the candle is across the lid too, and a piece that stands up would show the viewer its dark side.
   */
  lamp: {height: 70, spread: 24000, color: '#ffe2b0', glow: {day: 1.8, night: 6}, rest: .3, front: {day: -1, night: 1.6}},
  /**
   * The box's shadow on the paper (ground-shadow.js). What light there is from out of doors comes in three ways, by day and, the moon's, by night: window: its share
   * through the open window, red, green and blue (the sky is blue); round: from all round, off the wood and the gold; the rest through the shoji, at keyDir. soft: half the shoji's
   * size, as the tangent of the angle they are seen under. Read off the traced box on the traced sheet (tools/box-trace, autumn). night.sky: the moon's share by which
   * the room's pictures were lit; what the paper has of it is worked out from them (room-probe.js).
   */
  shadow: {day: {window: [.36, .42, .5], round: [.2, .11, .1], soft: .2}, night: {sky: .16}},
  /**
   * The visitor's lamp on the paper by night (ground-shadow.js): the same lantern, straight over the paper the hand is at. bright: how much it
   * gives where it is nearest, linear, on the paper's own colour. tooth: how high the fibres stand for it; mark: how much more of it the
   * watermark's thin lines give back; flame: half its size, plate units. read: the share of it that is left behind words (dark enough for
   * them to be read), which it nears over `clear` CSS pixels.
   */
  hand: {bright: 2.7, tooth: 2, mark: .9, flame: 20, read: .1, clear: 120},
  /** What the box stands on, for the light it throws back up the walls (scripts/bake-light.py): the page's paper by day, linear reflectance. */
  shelf: [.55, .48, .36],
  /** By night the paper is a dark one: the share of what the day's paper throws back that it does. */
  shelfNight: .35,
};

/**
 * The room round the box: a tsuke-shoin, the desk built under a low window, its shoji half open on a small garden. Traced ahead as pictures the
 * page lays behind the box (scripts/bake-room.py reads this; docs/adr/0053); the page reads it for what must stay on the sheet and in the window.
 * Plate units, x and z as the lid's. sheet: the paper the box stands on, its middle on the desk and half its size. window: the plane it stands in
 * (z), the stretch of it that is open (x), how high the sill's top is over the desk and how deep it goes back from that plane.
 * fibre: how wide one tile of the paper's fibres (theme.css --washi-fibre) lies on the sheet. desk: what its dark wood throws back, linear.
 * stand: the radius of the candlestick's foot, which stands under ROOM.candle.at on a corner of the sheet.
 */
export const SHOIN = {
  sheet: {at: [0, 25], half: [640, 455], fibre: 354},
  desk: [.035, .015, .0085], stand: 50,
  window: {z: -540, open: [-250, 1426], sill: 28, deep: 47}, // the shoji stand on the board on a low sill (15 mm); the open stretch is two leaves of 450 mm slid away
};

/**
 * The candlestick and its candle (scripts/room/shokudai.obj) as upright rounds, in shares of SHOIN.stand: how wide, from what height over the
 * sheet, to what height. Not in SHOIN: the pictures are traced from the model itself, so a change here does not call for a new bake.
 */
export const CANDLESTICK = [[1, 0, .13], [.75, .13, .28], [.5, .28, .38], [.31, .38, .5], [.2, .5, .57], [.11, .55, 1.4], [.165, 1.38, 1.52], [.105, 1.5, 2.16], [.2, 2.14, 2.24], [.36, 2.2, 2.3], [.6, 2.3, 2.38], [.78, 2.38, 2.52], [.18, 2.4, 3.76], [.23, 3.76, 4.36], [.3, 4.36, 5.5]];

/**
 * What the candlestick hides of the sheet and the desk from a camera looking along `view`: on their level, a round-ended stroke for each piece of
 * CANDLESTICK, r wide to each side. The pictures of the room have it in them, so what the page lays on the sheet has to leave these out.
 * @param {number[]} view @returns {{r: number, from: [number, number], to: [number, number]}[]}
 */
export function candlestickOnSheet(view) {
  const {stand} = SHOIN, [x, , z] = ROOM.candle.at, behind = height => /** @type {[number, number]} */ ([x - view[0] / view[1] * height * stand, z - view[2] / view[1] * height * stand]);
  return CANDLESTICK.map(([r, foot, top]) => ({r: r * stand, from: behind(foot), to: behind(top)}));
}

/**
 * How far the flame's light is off its place at time `t` (ms on the page's clock, as the flame's own picture is played: backdrop.js), in
 * plate units. null: at rest. flame: room/flame.json, worked out as a flow (scripts/flame-sim.py).
 * @param {number | null} t @param {{period: number, sway: number[][]}} flame
 */
export function candleWaver(t, {period, sway}) {
  if (t === null) return [0, 0, 0];
  const at = t / period % 1 * sway.length, from = sway[Math.floor(at)], to = sway[(Math.floor(at) + 1) % sway.length];
  return from.map((v, k) => v + (to[k] - v) * (at % 1));
}

/** [ms after it is lit, share of its light]: the flame flares, sinks back on the bare wick, then draws. */
const CANDLE_CATCH = [[0, 0], [140, .3], [420, .08], [900, .46], [1120, .38], [2100, 1]];
/** How much of its light the candle gives `t` ms after it was lit; 1 once it burns. */
export function candleCatch(t) {
  const next = CANDLE_CATCH.findIndex(([at]) => at > t);
  if (next < 0) return 1;
  const [[t0, a], [t1, b]] = [CANDLE_CATCH[Math.max(0, next - 1)], CANDLE_CATCH[next]], x = Math.max(0, (t - t0) / (t1 - t0));
  return a + (b - a) * x * x * (3 - 2 * x);
}

/** 'day' or 'night': the key of every {day, night} pair above. */
export const roomTime = night => night ? 'night' : 'day';

/**
 * The light that does not move, path traced ahead of time (scripts/bake-light.py reads these; three-pack.js BAKED_LIGHT_GLSL draws it).
 * max: thrown light at the picture's white; lidTexel: its texels a plate unit on the lid.
 * box: the walls that face the camera, in the walls' own uv (box.js band): `run` along them, right wall then front (from twice the body's
 * half width round to the lid's front left corner), `top` and `foot` their heights; texel: texels a plate unit (the lip's shade is some thirty units deep).
 */
export const BAKED_LIGHT = {max: 1.5, lidTexel: 1, box: {run: [730, 1976], top: -3, foot: -95, texel: .5}};
