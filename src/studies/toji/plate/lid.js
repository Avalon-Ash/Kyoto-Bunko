// The lid of the box: the painted field, the dome of the lid top, the soft swell the hills raise, how the pieces rest on
// it, and how the lid opens and the box leans. The one place these numbers are written (docs/adr/0029): the JS bakes and
// meshes, the GLSL (three-pack.js LID_GLSL), the CPU mirror of the vertex motion (export-glb.js poseKit) and the cords all
// read this table. Imports nothing, so node:test and the shooting scripts can read it.

export const LID = {
  /** Half size of the painted field, in plate units: the bakes (uSoft0, uIdent0, uFine0) cover exactly this rectangle. */
  picture: {halfW: 360, halfH: 230},
  /** Half size of the lid top up to its edge: the dome spans it, and the light trail and taps stop at it. */
  rim: {halfW: 370, halfH: 240},
  /** The lid top is a shallow dome: this high at the centre, falling to 0 at the rim (product of two parabolas). */
  dome: 3.2,
  /** The soft swell the hills and banks raise, at full rise; it fades out between `fade.from` and `fade.to` inside the picture's edge. */
  swell: 17,
  fade: {from: 44, to: 6},
  /** Height above the ground at which a part, a tree and a mist band rest. */
  rest: {part: .35, tree: .6, mist: .35},
  /** A part standing up (state A.y) moves from the ground under each point onto its foot line over this range. */
  standUp: [.1, .7],
  /** Finite-difference step for the ground's slope under a part. */
  slopeStep: 1.5,
  /** Opening: the lid (and everything on it) rises this far and slides back this far at opening = 1. */
  open: {lift: 360, slide: 650},
  /** The box leans with the hand about this height (y) on its centre line. */
  pivotY: -48,
};
