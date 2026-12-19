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

