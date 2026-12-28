// The vertex layouts: a plain vertex of 8 floats [x, y, z, nx, ny, nz, u, v] (the box), and what the plate shaders read for a piece
// on the lid, 16 floats (PART_VERTEX, written by reliefs.js).

/** Unpacked mesh vertex layout (the 8-float format above). Older loops in this folder still spell 8 and 24 out. */
export const VERTEX_FLOATS = 8;
export const VERTEX_OFFSET = Object.freeze({x: 0, y: 1, z: 2, nx: 3, ny: 4, nz: 5, u: 6, v: 7});

// The packed vertex starts with the unpacked geometry, followed by two vec4 attributes.
const OWNER_OFFSET = VERTEX_FLOATS, STYLE_OFFSET = OWNER_OFFSET + 4;
export const PART_VERTEX = Object.freeze({
  position: VERTEX_OFFSET.x, normal: VERTEX_OFFSET.nx, uv: VERTEX_OFFSET.u,
  owner: OWNER_OFFSET, style: STYLE_OFFSET, stride: STYLE_OFFSET + 4,
  // flag means one thing per mesh kind: on parts 1 = a bird (it sinks to its perch), on tree limbs 1 = bark (the limb shader's vBark).
  mat: STYLE_OFFSET + 1, flag: STYLE_OFFSET + 2, bias: STYLE_OFFSET + 3,
});

/** Append an unpacked vertex and its owner/style attributes in the GPU layout. */
export function appendPartVertex(out, vertices, from, owner, style) {
  const at = out.length;
  for (let i = 0; i < VERTEX_FLOATS; i++) out[at + i] = vertices[from + i];
  for (let i = 0; i < PART_VERTEX.style - PART_VERTEX.owner; i++) out[at + PART_VERTEX.owner + i] = owner[i];
  for (let i = 0; i < PART_VERTEX.stride - PART_VERTEX.style; i++) out[at + PART_VERTEX.style + i] = style[i];
}

/**
 * @typedef {{mat: number, vertices: number[]}} MeshChunk
 */

/**
 * The stretch of a list of triangles, [first vertex, how many], that takes in every one with a corner past the line nx x + nz z = past.
 * @param {Float32Array} data vertices laid out as PART_VERTEX @param {number} nx @param {number} nz @param {number} past @returns {[number, number]}
 */
export function stretchPast(data, nx, nz, past) {
  const {stride, position} = PART_VERTEX, beyond = v => data[v * stride + position] * nx + data[v * stride + position + 2] * nz > past;
  let from = 0, to = data.length / stride;
  while (from < to && !beyond(from)) from++;
  while (to > from && !beyond(to - 1)) to--;
  from -= from % 3;
  return [from, Math.ceil((to - from) / 3) * 3];
}

/**
 * Where the Sun or the Moon reaches the paper's level, as half planes [nx, nz, past] no point outside of which can stand in its light: a point of the box
 * and the paper it is over, down the light, share nx x + nz z across the light, and along the light the point is the further one.
 * @param {Uint8Array} data how much of it each texel sees, row 0 at z0 @param {number} width @param {number} height
 * @param {number[]} rect [x0, z0, x1, z1] in plate units @param {number[]} toward the way to it
 * @returns {[number, number, number][]}
 */
export function sunPlanes(data, width, height, [x0, z0, x1, z1], toward) {
  const flat = Math.hypot(toward[0], toward[2]), ax = flat ? toward[0] / flat : 1, az = flat ? toward[2] / flat : 0;
  const planes = /** @type {[number, number, number][]} */ ([[-az, ax, Infinity], [az, -ax, Infinity], [ax, az, Infinity]]);
  const cellX = (x1 - x0) / width, cellZ = (z1 - z0) / height;
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    if (!data[j * width + i]) continue;
    // The card reads between texels: a lit one reaches half a texel past its own edges.
    for (const x of [x0 + (i - .5) * cellX, x0 + (i + 1.5) * cellX]) for (const z of [z0 + (j - .5) * cellZ, z0 + (j + 1.5) * cellZ]) {
      for (const plane of planes) plane[2] = Math.min(plane[2], plane[0] * x + plane[1] * z);
    }
  }
  return planes;
}

/**
 * The stretch of the triangles that takes in every one past all the planes (each stretchPast's own stretch cut down to what they share), let out by `slack`.
 * @param {Float32Array} data @param {[number, number, number][]} planes @param {number} slack @returns {[number, number]}
 */
export function stretchWithin(data, planes, slack) {
  let from = 0, end = data.length / PART_VERTEX.stride;
  for (const [nx, nz, past] of planes) {
    const [first, count] = stretchPast(data, nx, nz, past - slack);
    from = Math.max(from, first); end = Math.min(end, first + count);
  }
  return [from, Math.max(0, end - from)];
}
