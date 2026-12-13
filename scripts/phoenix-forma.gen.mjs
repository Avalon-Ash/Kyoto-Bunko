// Writes the phoenix .forma: Kinkaku-ji ridge finial in the Japanese kinko metalwork manner.
// Orientation: bird faces -X; +Z is height above the ridge; Y orders depth (negative toward viewer) with 3D sculptural volume.
import {writeFileSync} from 'node:fs';

const f = v => +v.toFixed(2);
const rad = d => d * Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const out = [];
const piece = (mat, name, expr) => out.push(`# mesh ${mat}\n${name} = ${expr}\n`);

// --- Smooth spline & loft helpers ---

/** Catmull-Rom interpolation across control points (arrays of equal length) at normalized u in [0, 1]. */
function sampleSpline(pts, u) {
  const n = pts.length - 1;
  const s = clamp(u, 0, 1) * n;
  const i = Math.min(Math.floor(s), n - 1);
  const t = s - i;
  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[i + 1];
  const p3 = pts[Math.min(n, i + 2)];
  const t2 = t * t, t3 = t2 * t;
  return p1.map((_, k) =>
    0.5 * (
      (2 * p1[k]) +
      (-p0[k] + p2[k]) * t +
      (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
      (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3
    )
  );
}

/** Fewer samples than this and a tapering loft loses its tip. */
const LOD_MIN_STEPS = 4;
// --- Level of detail (one table): every loft's samples along its length and around its ring. ---
// The mesh ships inside the three.js chunk every visit loads, so it is kept near the size the plate's other creatures use.
// 2026-12-13: sculta's loft resampled each ring to its default 24 segments, which gave 41,670 triangles (1.6 MB); these
// values were lowered until the four-view preview stopped changing at the plate's viewing size.
const LOD = {
  ringSegs: 8,      // around a feather, leg, toe or tail plume (sculta's minimum)
  bodyRingSegs: 12, // around the body and neck, the one wide smooth surface
  stepScale: 0.4,   // samples along every loft, as a share of the counts the sculpt was designed with
};
/** Samples along a loft designed with `designed` steps, at the current level of detail. */
const lodSteps = designed => Math.max(LOD_MIN_STEPS, Math.round(designed * LOD.stepScale));

/** Formats a loft from an array of {z, ring: [[x,y], ...]} rows. */
function loftExpr(rows, segs = LOD.ringSegs) {
  const body = rows.map(({z, ring}) =>
    `  (${f(z)}, [${ring.map(([x, y]) => `(${f(x)},${f(y)})`).join(', ')}])`
  ).join(',\n');
  return `loft([\n${body}\n], segs=${segs})`;
}

/** Elliptical/teardrop CCW ring in XY plane. skew < 0 widens -X side (breast); skew > 0 widens +X side (occiput). */
function ovalRing(cx, cy, rx, ry, segs = 16, skew = 0) {
  const pts = [];
  for (let i = 0; i < segs; i++) {
    const a = (2 * Math.PI * i) / segs;
    const ca = Math.cos(a), sa = Math.sin(a);
    pts.push([cx + rx * ca, cy + ry * sa * (1 + skew * ca)]);
  }
  return pts;
}

/**
 * 3D sculpted feather vane built as a local-Z loft (z: 0 -> len) with raised central midrib,
 * sickle curve in local +X, arched 3D camber/cup in local Y, and optional twist around Z.
 */
function featherLoft({
  len,
  width,
  thick = 0.42,
  curveX = 0,       // tip deflection in local +X (sickle sweep)
  curveY = 0,       // tip deflection in local Y (negative curls tips gently inward for sculptural arch)
  archY = 0,        // mid-span outward bow in local Y
  sWaveX = 0,       // secondary S-wave in X
  camber = 0.22,    // cross-section spooning
  twistDeg = 0,     // total twist along length
  rootWidth = 0.36, // width fraction at root
  bellyPos = 0.38,  // position of max width along [0, 1]
  tipSharp = 0.78,  // exponent controlling taper sharpness at tip
  steps = lodSteps(12),
  ridgeSign = 1,    // +1: raised midrib on +Y side; -1: on -Y side
}) {
  const rows = [];
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const z = len * t;
    const cx = curveX * Math.pow(t, 1.8) + sWaveX * Math.sin(2 * Math.PI * t) * Math.pow(t, 0.85);
    const cy = curveY * Math.pow(t, 1.65) + archY * Math.sin(Math.PI * Math.pow(t, 0.85));
    let env;
    if (t <= bellyPos) {
      const u = t / bellyPos;
      env = rootWidth + (1 - rootWidth) * Math.sin(u * Math.PI * 0.5);
    } else {
      const u = (t - bellyPos) / (1 - bellyPos);
      env = Math.pow(Math.cos(u * Math.PI * 0.5), tipSharp);
    }
    const w = Math.max(0.07, width * 0.5 * env);
    const h = Math.max(0.06, thick * (1 - 0.68 * Math.pow(t, 1.15)));
    const c = camber * w * (1 - 0.55 * t) * ridgeSign;
    const tw = rad(twistDeg * t);
    const ct = Math.cos(tw), st = Math.sin(tw);
    const raw = [
      [-w, -c],
      [-0.48 * w, -0.42 * h * ridgeSign - 0.35 * c],
      [0, -0.52 * h * ridgeSign - 0.45 * c],
      [0.48 * w, -0.42 * h * ridgeSign - 0.35 * c],
      [w, -c],
      [0.48 * w, 0.48 * h * ridgeSign],
      [0, 1.0 * h * ridgeSign],
      [-0.48 * w, 0.48 * h * ridgeSign],
    ];
    const ordered = ridgeSign >= 0 ? raw : [...raw].reverse();
    const ring = ordered.map(([px, py]) => [cx + px * ct - py * st, cy + px * st + py * ct]);
    rows.push({z, ring});
  }
  return loftExpr(rows);
}

/** Places a local-Z solid at (ox, oy, oz) with unambiguous chained rotations: roll(X) -> pitch(Y) -> yaw(Z). */
function orient(expr, {ox = 0, oy = 0, oz = 0, rx = 0, ry = 0, rz = 0}) {
  let s = expr;
  if (Math.abs(rx) > 0.01) s += ` | rot(${f(rx)},0,0)`;
  if (Math.abs(ry) > 0.01) s += ` | rot(0,${f(ry)},0)`;
  if (Math.abs(rz) > 0.01) s += ` | rot(0,0,${f(rz)})`;
  if (Math.abs(ox) > 0.01 || Math.abs(oy) > 0.01 || Math.abs(oz) > 0.01) {
    s += ` | move(${f(ox)},${f(oy)},${f(oz)})`;
  }
  return s;
}

// =============================================================================
// Shared Anatomical Landmarks (Single Source of Truth)
// =============================================================================

const SLAB_H = 1.4;
/** The cap's top: the bird stands here. */
const PLINTH_TOP = 8;
const CAP_H = 1;
const PLINTH_H = f(PLINTH_TOP - CAP_H - SLAB_H);

// Continuous body + S-neck + head profile: [z, xFront (-X), xBack (+X), halfY, skew]
// Refined smooth throat-to-jaw contour, proud diagonal chest, sleek lower belly blending cleanly into thighs and rump
const BODY_CTRL = [
  [17.3, -1.1,  2.6, 0.65, -0.05], // rounded lower keel
  [18.1, -2.9,  4.8, 1.98, -0.10], // lower belly meeting upper hips cleanly
  [19.7, -4.4,  7.0, 2.70, -0.16], // pelvis & rump emergence
  [21.7, -5.6,  7.5, 3.00, -0.20], // lower breast & rump
  [24.3, -6.6,  5.6, 3.08, -0.22], // proud puffed breast
  [27.2, -6.6,  3.2, 2.86, -0.18], // upper chest & mid-back
  [29.8, -6.0,  0.9, 2.32, -0.12], // shoulders
  [32.3, -5.8, -1.5, 1.60, -0.04], // base of neck
  [35.0, -7.0, -4.1, 1.24,  0.00], // lower S-neck thrust forward
  [38.0, -7.4, -4.9, 1.12,  0.00], // mid S-neck forward apex
  [40.8, -6.5, -4.2, 1.08,  0.00], // upper S-neck arching gracefully back
  [43.1, -6.6, -4.0, 1.18,  0.06], // smooth throat-to-chin swell (no pinch)
  [44.6, -7.8, -3.9, 1.48,  0.16], // sleek cheek & jaw
  [45.9, -8.7, -3.9, 1.60,  0.20], // eye level / skull
  [47.1, -7.6, -4.6, 1.26,  0.12], // noble forehead sloping into beak
  [47.9, -6.2, -5.3, 0.38,  0.00], // crown apex
];

// Landmarks derived directly from BODY_CTRL
const HEAD_BILL_SOCKET = [-8.15, 0, 45.55];
const HEAD_EYE_POS     = [-7.05, 1.42, 46.00]; // mirrored at +/- Y
const HEAD_CREST_ROOT  = [-5.0, 0, 47.45];
const SHOULDER_NEAR    = [-0.7, -2.35, 28.4];
const SHOULDER_FAR     = [-0.9,  2.35, 28.6];
const RUMP_ORIGIN      = [6.6, 0, 20.8];

// Foot stance on plinth top (plinth is 11.5 x 5.6 => x in [-5.75, 5.75], y in [-2.8, 2.8])
const NEAR_FOOT = {x: -1.60, y: -1.30, z: PLINTH_TOP};
const FAR_FOOT  = {x:  1.35, y:  1.30, z: PLINTH_TOP};

// =============================================================================
// Emit Header & Pedestal (slab, plinth and cap as on the plate since 5abbf44)
// =============================================================================

out.push(`# Kinkaku ridge ornament: sculptural golden phoenix in the Japanese kinko metalwork manner.
# Faces -X; +Z is height above ridge; Y is depth (negative nearer viewer).
# Written by scripts/phoenix-forma.gen.mjs; edit that, not the numbers here.
`);

piece('kirikane', 'slab', `box(15,7,${SLAB_H},z0=0)`);
piece('hyomonGold', 'plinth', `box(11.5,5.6,${PLINTH_H},z0=${SLAB_H}) | bevel(vertical,0.6)`);
piece('kirikane', 'cap', `box(13,6.4,${CAP_H},z0=${f(PLINTH_TOP - CAP_H)})`);

// =============================================================================
// 1. Continuous Sculpted Body + S-Neck + Head
// =============================================================================

const BODY_SAMPLES = lodSteps(40);
const bodyRows = [];
for (let k = 0; k <= BODY_SAMPLES; k++) {
  const u = k / BODY_SAMPLES;
  const [z, xF, xB, ry, skew] = sampleSpline(BODY_CTRL, u);
  const cx = (xF + xB) * 0.5;
  const rx = Math.max(0.32, (xB - xF) * 0.5);
  bodyRows.push({z, ring: ovalRing(cx, 0, rx, Math.max(0.30, ry), 16, skew)});
}
piece('hyomonGold', 'body', loftExpr(bodyRows, LOD.bodyRingSegs));

// =============================================================================
// 2. Sculpted Head Features: Downward-Hooked Noble Beak, Paired Eyes, Flowing Crest
// =============================================================================

// Upper mandible: noble gentle hook curving downward at tip
const upperBill = featherLoft({
  len: 4.4, width: 1.44, thick: 0.86, curveX: -0.92, camber: 0.14,
  rootWidth: 1.0, bellyPos: 0.08, tipSharp: 0.9, steps: lodSteps(10), ridgeSign: 1,
});
piece('kirikane', 'billUpper', orient(upperBill, {
  ox: HEAD_BILL_SOCKET[0], oy: HEAD_BILL_SOCKET[1], oz: HEAD_BILL_SOCKET[2] + 0.16,
  ry: -88,
}));

// Lower mandible: sleeker, gently parted in a proud cry
const lowerBill = featherLoft({
  len: 3.0, width: 1.02, thick: 0.50, curveX: -0.35, camber: 0.10,
  rootWidth: 1.0, bellyPos: 0.08, tipSharp: 0.9, steps: lodSteps(8), ridgeSign: -1,
});
piece('kirikane', 'billLower', orient(lowerBill, {
  ox: HEAD_BILL_SOCKET[0] + 0.25, oy: HEAD_BILL_SOCKET[1], oz: HEAD_BILL_SOCKET[2] - 0.34,
  ry: -102,
}));

// Paired glossy lacquer eyes (symmetrical on both sides)
piece('lacquer', 'eyeNear', `sphere(0.52) | scale(1.05,0.65,0.95) | move(${f(HEAD_EYE_POS[0])},${f(-HEAD_EYE_POS[1])},${f(HEAD_EYE_POS[2])})`);
piece('lacquer', 'eyeFar',  `sphere(0.52) | scale(1.05,0.65,0.95) | move(${f(HEAD_EYE_POS[0])},${f(HEAD_EYE_POS[1])},${f(HEAD_EYE_POS[2])})`);

// Crown crest: 5 lyrical plumes arching cleanly above the neck-wing gap so the head silhouette reads with razor clarity
const CREST_SPEC = [
  {len: 10.2, w: 1.28, pitch: 52, curveX: 2.4, sWaveX: -0.8, yOff:  0.00, yCup:  0.0,  zOff:  0.22, mat: 'kirikane'},
  {len:  9.0, w: 1.18, pitch: 61, curveX: 2.2, sWaveX: -0.7, yOff: -0.34, yCup: -0.50, zOff: -0.05, mat: 'hyomonGold'},
  {len:  9.0, w: 1.18, pitch: 61, curveX: 2.2, sWaveX: -0.7, yOff:  0.34, yCup:  0.50, zOff: -0.05, mat: 'hyomonGold'},
  {len:  7.4, w: 1.08, pitch: 74, curveX: 1.9, sWaveX: -0.5, yOff:  0.00, yCup:  0.0,  zOff: -0.42, mat: 'kirikane'},
  {len:  5.6, w: 0.96, pitch: 90, curveX: 1.5, sWaveX: -0.3, yOff:  0.00, yCup:  0.0,  zOff: -0.85, mat: 'hyomonGold'},
];
CREST_SPEC.forEach((c, i) => {
  const geom = featherLoft({
    len: c.len, width: c.w, thick: 0.34, curveX: c.curveX, curveY: c.yCup,
    sWaveX: c.sWaveX, rootWidth: 0.36, bellyPos: 0.38, steps: lodSteps(10), ridgeSign: c.yOff <= 0 ? -1 : 1,
  });
  piece(c.mat, `crest${i}`, orient(geom, {
    ox: HEAD_CREST_ROOT[0], oy: c.yOff, oz: HEAD_CREST_ROOT[2] + c.zOff,
    ry: c.pitch,
  }));
});

// =============================================================================
// 3. Anatomical Legs (Continuous Feathered Thigh -> Bent Hock -> Tarsus) & Gripping Talons
// =============================================================================

function buildLeg(name, foot, {strideShiftX = 0, hockBackX = 2.30, hipX = 0.2, ySign = -1}) {
  const ctrl = [
    [PLINTH_TOP + 0.15, foot.x,                       foot.y,                0.78, 0.76], // ankle boss
    [PLINTH_TOP + 1.35, foot.x + 0.55,                foot.y + ySign * 0.04, 0.54, 0.52], // lower tarsus
    [PLINTH_TOP + 3.40, foot.x + 1.45,                foot.y + ySign * 0.08, 0.52, 0.50], // mid tarsus
    [PLINTH_TOP + 5.35, foot.x + hockBackX,           foot.y + ySign * 0.12, 0.76, 0.70], // backward-bent tarsal joint
    [PLINTH_TOP + 6.75, foot.x + hockBackX - 0.55,    foot.y + ySign * 0.16, 1.20, 0.96], // feathered cuff above joint
    [PLINTH_TOP + 9.00, foot.x + strideShiftX + 0.55, foot.y + ySign * 0.20, 1.74, 1.22], // sleek feathered drumstick
    [PLINTH_TOP + 11.4, hipX,                         foot.y + ySign * 0.08, 2.08, 1.32], // hip tucked smoothly into flank
    [PLINTH_TOP + 13.2, hipX,                         foot.y * 0.45,         1.80, 1.05], // deep internal anchor
  ];
  const rows = [];
  const steps = lodSteps(18);
  for (let k = 0; k <= steps; k++) {
    const [z, cx, cy, rx, ry] = sampleSpline(ctrl, k / steps);
    rows.push({z, ring: ovalRing(cx, cy, Math.max(0.3, rx), Math.max(0.3, ry), 12)});
  }
  piece('hyomonGold', name, loftExpr(rows));
}

buildLeg('nearLeg', NEAR_FOOT, {strideShiftX: 0.45, hockBackX: 2.30, hipX: -0.45, ySign: -1});
buildLeg('farLeg',  FAR_FOOT,  {strideShiftX: 0.15, hockBackX: 2.10, hipX:  1.50, ySign:  1});

/** Gripping avian foot (3 splayed arched forward talons + 1 bracing hind talon + ankle pad) flush on PLINTH_TOP. */
function buildFoot(name, foot, ySign) {
  const toes = [
    {yaw: 180 + ySign * 28, len: 2.70, r0: 0.40}, // outer forward talon
    {yaw: 180,              len: 3.45, r0: 0.45}, // long middle forward talon
    {yaw: 180 - ySign * 26, len: 2.55, r0: 0.38}, // inner forward talon
    {yaw: 0,                len: 2.15, r0: 0.38}, // hind bracing talon (hallux)
  ];
  const parts = [];
  parts.push(`sphere(0.84) | scale(1.15,1.0,0.68) | move(${f(foot.x)},${f(foot.y)},${f(foot.z + 0.46)})`);
  for (const toe of toes) {
    const rows = [];
    const steps = lodSteps(8);
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const dist = toe.len * t;
      const r = Math.max(0.09, toe.r0 * (1 - 0.76 * Math.pow(t, 1.45) + 0.10 * Math.sin(Math.PI * t)));
      const arch = 0.46 * Math.sin(Math.PI * Math.pow(t, 0.8)) * (1 - 0.72 * t);
      const zAbove = r + arch;
      rows.push({z: dist, ring: ovalRing(-zAbove, 0, r * 0.90, r, 8)});
    }
    parts.push(orient(loftExpr(rows), {
      ox: foot.x, oy: foot.y, oz: foot.z,
      ry: 90, rz: toe.yaw,
    }));
  }
  const combined = parts[0] + '\n  ' + parts.slice(1).map(p => `| add(${p})`).join('\n  ');
  piece('hyomonGold', name, combined);
}

buildFoot('nearFoot', NEAR_FOOT, -1);
buildFoot('farFoot',  FAR_FOOT,   1);

// =============================================================================
// 4. Sculpted Shingled 3D Wings (Crescent Silhouette + Balanced R-View Chalice + Clear Crest Separation)
// =============================================================================

function buildWing(prefix, shoulder, side, {
  armArc,
  flightSpecs,
  covertMid,
  covertUpper,
}) {
  // 4a. Sleek sculpted wing bow seamlessly anchoring shoulder into leading primary
  const armRows = [];
  const armSteps = lodSteps(12);
  for (let k = 0; k <= armSteps; k++) {
    const t = k / armSteps;
    const [ax, ay, az] = sampleSpline(armArc, t);
    const rx = 2.00 * (1 - 0.62 * t);
    const ry = 1.08 * (1 - 0.56 * t);
    armRows.push({z: az, ring: ovalRing(ax, ay, rx, ry, 12, -0.15)});
  }
  piece('hyomonGold', `${prefix}Bow`, loftExpr(armRows));

  // 4b. Tightly shingled flight feathers: solid sculpted inner 2/3, crescent trailing silhouette, crisp tips
  flightSpecs.forEach((sp, i) => {
    const [rx, ry, rz] = sampleSpline(armArc, sp.u);
    const feather = featherLoft({
      len: sp.len,
      width: sp.w,
      thick: 0.42,
      curveX: sp.curveX,
      archY: side * sp.archY,
      curveY: side * sp.curveY,
      camber: 0.20,
      twistDeg: side * (sp.twist ?? 10),
      rootWidth: 0.58,
      bellyPos: 0.45,
      tipSharp: 0.72,
      steps: lodSteps(12),
      ridgeSign: side,
    });
    piece('hyomonGold', `${prefix}Flight${i}`, orient(feather, {
      ox: rx,
      oy: ry + side * (0.08 * i),
      oz: rz,
      rx: -side * sp.roll,
      ry: sp.pitch,
    }));
  });

  // 4c. Mid coverts (kirikane): broad scalloped plumage hugging flush against the wing surface
  covertMid.forEach((cv, i) => {
    const [rx, ry, rz] = sampleSpline(armArc, cv.u);
    const feather = featherLoft({
      len: cv.len,
      width: cv.w,
      thick: 0.34,
      curveX: cv.curveX,
      archY: side * 0.42,
      curveY: side * 0.04,
      camber: 0.22,
      twistDeg: side * 6,
      rootWidth: 0.70,
      bellyPos: 0.42,
      tipSharp: 0.62,
      steps: lodSteps(8),
      ridgeSign: side,
    });
    piece('kirikane', `${prefix}MidCov${i}`, orient(feather, {
      ox: rx - 0.12,
      oy: ry + side * (0.26 + 0.04 * i),
      oz: rz + 0.14,
      rx: -side * cv.roll,
      ry: cv.pitch,
    }));
  });

  // 4d. Upper shoulder coverts (hyomonGold)
  covertUpper.forEach((cv, i) => {
    const [rx, ry, rz] = sampleSpline(armArc, cv.u);
    const feather = featherLoft({
      len: cv.len,
      width: cv.w,
      thick: 0.28,
      curveX: cv.curveX,
      archY: side * 0.22,
      curveY: 0,
      camber: 0.20,
      rootWidth: 0.78,
      bellyPos: 0.40,
      tipSharp: 0.58,
      steps: lodSteps(8),
      ridgeSign: side,
    });
    piece('hyomonGold', `${prefix}TopCov${i}`, orient(feather, {
      ox: rx - 0.24,
      oy: ry + side * (0.45 + 0.03 * i),
      oz: rz + 0.26,
      rx: -side * cv.roll,
      ry: cv.pitch,
    }));
  });
}

// Near wing (-Y): sweeping crescent silhouette; lower secondaries tuck upward-back to open space before the tail!
const NEAR_ARM = [
  [SHOULDER_NEAR[0] + 2.0, SHOULDER_NEAR[1] + 0.1, SHOULDER_NEAR[2] - 2.2],
  [SHOULDER_NEAR[0] + 0.2, SHOULDER_NEAR[1],       SHOULDER_NEAR[2]],
  [SHOULDER_NEAR[0] - 0.2, SHOULDER_NEAR[1] - 1.1, SHOULDER_NEAR[2] + 4.4],
  [SHOULDER_NEAR[0] + 1.2, SHOULDER_NEAR[1] - 2.3, SHOULDER_NEAR[2] + 8.6],
];

buildWing('near', SHOULDER_NEAR, -1, {
  armArc: NEAR_ARM,
  flightSpecs: [
    // Crescent length progression: bold soaring primaries tapering smoothly into sleek tucked secondaries
    {u: 1.00, len: 21.4, w: 3.9, pitch: 18, roll: 16, curveX: 7.4, archY: 1.6, curveY: -0.95, twist: 12},
    {u: 0.90, len: 20.6, w: 4.0, pitch: 25, roll: 15, curveX: 6.8, archY: 1.5, curveY: -0.82, twist: 11},
    {u: 0.80, len: 19.2, w: 4.0, pitch: 32, roll: 14, curveX: 5.9, archY: 1.3, curveY: -0.62, twist: 10},
    {u: 0.68, len: 17.4, w: 3.9, pitch: 39, roll: 13, curveX: 4.9, archY: 1.1, curveY: -0.45, twist:  8},
    {u: 0.56, len: 15.2, w: 3.8, pitch: 46, roll: 12, curveX: 3.9, archY: 1.0, curveY: -0.30, twist:  7},
    {u: 0.44, len: 13.0, w: 3.6, pitch: 54, roll: 11, curveX: 2.9, archY: 0.8, curveY: -0.18, twist:  5},
    {u: 0.30, len: 10.8, w: 3.4, pitch: 62, roll: 10, curveX: 1.9, archY: 0.6, curveY: -0.08, twist:  3},
    {u: 0.14, len:  8.6, w: 3.1, pitch: 71, roll:  8, curveX: 1.1, archY: 0.4, curveY:  0.00, twist:  1},
  ],
  covertMid: [
    {u: 0.95, len: 10.6, w: 3.9, pitch: 23, roll: 15, curveX: 2.8},
    {u: 0.78, len: 10.2, w: 4.0, pitch: 33, roll: 14, curveX: 2.4},
    {u: 0.60, len:  9.4, w: 3.9, pitch: 43, roll: 13, curveX: 1.9},
    {u: 0.42, len:  8.4, w: 3.7, pitch: 53, roll: 11, curveX: 1.5},
    {u: 0.24, len:  7.2, w: 3.4, pitch: 64, roll:  9, curveX: 1.0},
  ],
  covertUpper: [
    {u: 0.86, len: 6.4, w: 3.6, pitch: 28, roll: 14, curveX: 1.5},
    {u: 0.64, len: 6.2, w: 3.7, pitch: 41, roll: 13, curveX: 1.3},
    {u: 0.42, len: 5.7, w: 3.6, pitch: 54, roll: 11, curveX: 1.0},
    {u: 0.20, len: 5.0, w: 3.3, pitch: 66, roll:  9, curveX: 0.7},
  ],
});

// Far wing (+Y): matched height in R view (balanced chalice!), cleanly offset behind crown crest in F view!
const FAR_ARM = [
  [SHOULDER_FAR[0] + 1.8, SHOULDER_FAR[1] - 0.1, SHOULDER_FAR[2] - 2.0],
  [SHOULDER_FAR[0] + 0.1, SHOULDER_FAR[1],       SHOULDER_FAR[2]],
  [SHOULDER_FAR[0] - 0.6, SHOULDER_FAR[1] + 1.1, SHOULDER_FAR[2] + 4.6],
  [SHOULDER_FAR[0] + 0.4, SHOULDER_FAR[1] + 2.3, SHOULDER_FAR[2] + 8.8],
];

buildWing('far', SHOULDER_FAR, 1, {
  armArc: FAR_ARM,
  flightSpecs: [
    // Symmetrical height to near wing in R view (~57.5), leading edge cleanly clearing the crown crest in F view!
    {u: 1.00, len: 20.6, w: 3.9, pitch: 12, roll: 16, curveX: 8.2, archY: 1.6, curveY: -0.95, twist: 12},
    {u: 0.88, len: 19.8, w: 4.0, pitch: 19, roll: 15, curveX: 7.4, archY: 1.5, curveY: -0.82, twist: 11},
    {u: 0.76, len: 18.5, w: 4.0, pitch: 27, roll: 14, curveX: 6.4, archY: 1.3, curveY: -0.62, twist: 10},
    {u: 0.62, len: 16.8, w: 3.9, pitch: 35, roll: 13, curveX: 5.3, archY: 1.1, curveY: -0.45, twist:  8},
    {u: 0.48, len: 14.8, w: 3.7, pitch: 43, roll: 12, curveX: 4.2, archY: 1.0, curveY: -0.30, twist:  7},
    {u: 0.34, len: 12.6, w: 3.5, pitch: 52, roll: 11, curveX: 3.1, archY: 0.8, curveY: -0.18, twist:  5},
    {u: 0.18, len: 10.2, w: 3.3, pitch: 61, roll:  9, curveX: 2.1, archY: 0.5, curveY: -0.06, twist:  3},
  ],
  covertMid: [
    {u: 0.92, len: 10.4, w: 3.9, pitch: 18, roll: 15, curveX: 3.2},
    {u: 0.72, len:  9.8, w: 4.0, pitch: 29, roll: 14, curveX: 2.7},
    {u: 0.52, len:  9.0, w: 3.8, pitch: 40, roll: 12, curveX: 2.1},
    {u: 0.32, len:  8.0, w: 3.6, pitch: 52, roll: 10, curveX: 1.5},
  ],
  covertUpper: [
    {u: 0.84, len: 6.2, w: 3.6, pitch: 23, roll: 14, curveX: 1.7},
    {u: 0.58, len: 5.9, w: 3.7, pitch: 37, roll: 13, curveX: 1.4},
    {u: 0.32, len: 5.3, w: 3.4, pitch: 51, roll: 11, curveX: 1.0},
  ],
});

// =============================================================================
// 5. Calligraphic S-Wave Tail Cascade (True Japanese Ho-o Inflection & Flourish Tips)
// =============================================================================

// Lush scalloped rump coverts curving gently upward along the emerging tail stems (zero gap under coverts!)
const TAIL_COVERTS = [
  {y: -1.42, zOff:  0.35, len: 7.4, w: 2.7, pitch: 82, curveX: -1.6, yCup: -0.45},
  {y: -0.50, zOff:  0.75, len: 8.6, w: 3.0, pitch: 76, curveX: -2.0, yCup: -0.20},
  {y:  0.50, zOff:  0.75, len: 8.6, w: 3.0, pitch: 76, curveX: -2.0, yCup:  0.20},
  {y:  1.42, zOff:  0.35, len: 7.4, w: 2.7, pitch: 82, curveX: -1.6, yCup:  0.45},
];
TAIL_COVERTS.forEach((tc, i) => {
  const geom = featherLoft({
    len: tc.len, width: tc.w, thick: 0.36, curveX: tc.curveX, curveY: tc.yCup,
    camber: 0.22, rootWidth: 0.65, bellyPos: 0.36, steps: lodSteps(8), ridgeSign: tc.y <= 0 ? -1 : 1,
  });
  piece('kirikane', `tailCov${i}`, orient(geom, {
    ox: RUMP_ORIGIN[0] - 0.9,
    oy: tc.y,
    oz: RUMP_ORIGIN[2] + tc.zOff,
    ry: tc.pitch,
  }));
});

/**
 * Builds a calligraphic S-wave tail plume in world-Z loft:
 * sweeps outward-back from rump -> surges steeply up in a lush S-waist -> curls gracefully BACK (+X) at the flame tip!
 */
function buildTailPlume(name, mat, {
  ctrlXZ,
  yRoot,
  yTip,
  yWave = 0.45,
  halfW = 0.98,
  thick = 0.36,
  steps = lodSteps(24),
}) {
  const rows = [];
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const [cx, z] = sampleSpline(ctrlXZ, t);
    const dt = 0.01;
    const [xA, zA] = sampleSpline(ctrlXZ, clamp(t - dt, 0, 1));
    const [xB, zB] = sampleSpline(ctrlXZ, clamp(t + dt, 0, 1));
    const slope = (xB - xA) / Math.max(0.28, zB - zA);
    const scaleX = Math.min(1.40, Math.hypot(1, slope * 0.68));

    const cy = yRoot + (yTip - yRoot) * Math.pow(t, 1.1) + yWave * Math.sin(Math.PI * 1.6 * t);
    // Calligraphic streamer: slender sinuous shaft -> subtle ornate phoenix-plume swell near 0.76 -> sharp sweeping tip
    let env;
    if (t < 0.72) {
      env = 0.45 + 0.42 * Math.sin((t / 0.72) * Math.PI * 0.55) + 0.16 * Math.pow(t / 0.72, 2.2);
    } else {
      const u = (t - 0.72) / 0.28;
      env = Math.pow(Math.cos(u * Math.PI * 0.5), 0.72) * 1.02;
    }
    const hx = Math.max(0.10, halfW * env * scaleX);
    const hy = Math.max(0.09, thick * (1 - 0.56 * Math.pow(t, 1.25)));
    const ring = [
      [cx + hx,          cy],
      [cx + 0.46 * hx,   cy + 0.56 * hy],
      [cx,               cy + 1.00 * hy],
      [cx - 0.46 * hx,   cy + 0.56 * hy],
      [cx - hx,          cy],
      [cx - 0.46 * hx,   cy - 0.56 * hy],
      [cx,               cy - 1.00 * hy],
      [cx + 0.46 * hx,   cy - 0.56 * hy],
    ];
    rows.push({z, ring});
  }
  piece(mat, name, loftExpr(rows));
}

// 7 hierarchically layered Japanese S-wave tail plumes centered cleanly at Y=0:
// Notice the true S-inflection: sweep low-back -> rise nearly vertical / gently inward -> flick gracefully BACK (+X) at tips!
const [rx0, , rz0] = RUMP_ORIGIN;
const TAIL_SPECS = [
  // Master King Plume (centerline Y=0, tallest S-wave crest curling gracefully back!)
  {
    mat: 'hyomonGold', yRoot: 0.00, yTip: 0.00, yWave: -0.45, halfW: 1.04,
    ctrlXZ: [
      [rx0,        rz0],
      [rx0 +  6.2, rz0 +  1.8],
      [rx0 + 11.2, rz0 +  9.0],
      [rx0 + 11.4, rz0 + 19.6],
      [rx0 + 14.6, rz0 + 27.6],
      [rx0 + 20.2, rz0 + 31.8],
    ],
  },
  // Grand Secondary Plume (near -Y): reaches boldly back & up in parallel calligraphic S-rhythm
  {
    mat: 'kirikane', yRoot: -0.60, yTip: -0.90, yWave: -0.40, halfW: 0.98,
    ctrlXZ: [
      [rx0,        rz0 -  0.1],
      [rx0 +  6.8, rz0 +  1.3],
      [rx0 + 12.4, rz0 +  7.0],
      [rx0 + 13.6, rz0 + 15.6],
      [rx0 + 17.0, rz0 + 22.2],
      [rx0 + 21.8, rz0 + 25.2],
    ],
  },
  // Grand Secondary Plume (far +Y): echoes the exact S-inflection on the far side
  {
    mat: 'kirikane', yRoot: 0.60, yTip: 0.90, yWave: 0.40, halfW: 0.96,
    ctrlXZ: [
      [rx0,        rz0 -  0.1],
      [rx0 +  7.0, rz0 +  0.9],
      [rx0 + 13.0, rz0 +  5.6],
      [rx0 + 14.8, rz0 + 12.8],
      [rx0 + 18.2, rz0 + 18.2],
      [rx0 + 22.4, rz0 + 20.6],
    ],
  },
  // Mid Flowing Plume (near -Y)
  {
    mat: 'hyomonGold', yRoot: -1.12, yTip: -1.62, yWave: -0.35, halfW: 0.90,
    ctrlXZ: [
      [rx0,        rz0 -  0.3],
      [rx0 +  6.2, rz0 +  0.4],
      [rx0 + 11.8, rz0 +  3.5],
      [rx0 + 14.6, rz0 +  9.0],
      [rx0 + 18.0, rz0 + 13.2],
      [rx0 + 21.0, rz0 + 15.0],
    ],
  },
  // Mid Flowing Plume (far +Y)
  {
    mat: 'hyomonGold', yRoot: 1.12, yTip: 1.62, yWave: 0.35, halfW: 0.88,
    ctrlXZ: [
      [rx0,        rz0 -  0.3],
      [rx0 +  5.8, rz0 +  0.2],
      [rx0 + 11.0, rz0 +  2.7],
      [rx0 + 13.6, rz0 +  7.2],
      [rx0 + 16.6, rz0 + 10.6],
      [rx0 + 19.2, rz0 + 12.0],
    ],
  },
  // Lower Trailing Accent Plume (near -Y)
  {
    mat: 'kirikane', yRoot: -0.45, yTip: -0.95, yWave: 0.25, halfW: 0.82,
    ctrlXZ: [
      [rx0 -  0.2, rz0 -  0.7],
      [rx0 +  4.8, rz0 -  0.2],
      [rx0 +  9.2, rz0 +  1.4],
      [rx0 + 12.0, rz0 +  4.4],
      [rx0 + 15.0, rz0 +  7.2],
    ],
  },
  // Lower Trailing Accent Plume (far +Y)
  {
    mat: 'hyomonGold', yRoot: 0.45, yTip: 0.95, yWave: -0.25, halfW: 0.82,
    ctrlXZ: [
      [rx0 -  0.2, rz0 -  0.7],
      [rx0 +  4.4, rz0 -  0.3],
      [rx0 +  8.4, rz0 +  1.0],
      [rx0 + 11.0, rz0 +  3.4],
      [rx0 + 13.6, rz0 +  5.6],
    ],
  },
];

TAIL_SPECS.forEach((spec, i) => buildTailPlume(`tail${i}`, spec.mat, spec));

// Each named piece above is independently watertight; use `--scene` to export/render all parts together.
// Usage: node scripts/phoenix-forma.gen.mjs [out.forma], then node scripts/build-plate-models.mjs (ADR 0031).
writeFileSync(process.argv[2] ?? new URL('../src/studies/toji/plate/models/phoenix.forma', import.meta.url), out.join('\n'));
