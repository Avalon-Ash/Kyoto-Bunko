// Dev only: the box and the lid's ground at rest as a .glb, for a path-traced reference render in ThreeRT (docs/MAKIE_THREERT_REFERENCE.md).
// The ground is raised here by the same numbers the GPU uses (three-pack.js GROUND_GLSL). Procedural shading (nashiji layers,
// kirikane, ryusui) does not travel: the ground carries one colour per material from the ident map, and every surface a plain PBR
// material. shortcut: the relief pieces (reliefs.js) are not exported; add them, with their atlas's height, when a reference needs them.
// Loaded only from three-renderer.js under import.meta.env.DEV with ?export=glb, so it never reaches the built site.
import * as THREE from 'three';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {MAT} from './vocab.js';
import {MAT_LOOK} from './mat.js';
import {BOX_MATERIALS, sliceBox} from './three-pack.js';
import {LID} from './lid.js';

// The lid and the pose numbers the GPU motion uses, from the one table (lid.js, docs/adr/0029).
const HALF = [LID.picture.halfW, LID.picture.halfH], SWELL = LID.swell;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** The CPU mirror of the lid's ground for one pose. */
export function poseKit(pose) {
  const {soft, ident, mw, mh, a} = pose;
  const sample = (u, v) => {
    const x = Math.min(soft.sw - 1, Math.max(0, u * soft.sw - .5)), y = Math.min(soft.sh - 1, Math.max(0, v * soft.sh - .5));
    const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(soft.sw - 1, x0 + 1), y1 = Math.min(soft.sh - 1, y0 + 1), fx = x - x0, fy = y - y0;
    const at = (i, j) => soft.data[j * soft.sw + i];
    return (at(x0, y0) * (1 - fx) + at(x1, y0) * fx) * (1 - fy) + (at(x0, y1) * (1 - fx) + at(x1, y1) * fx) * fy;
  };
  const identAt = (u, v) => (Math.min(mh - 1, Math.max(0, Math.floor(v * mh))) * mw + Math.min(mw - 1, Math.max(0, Math.floor(u * mw)))) * 2;
  /** GROUND_GLSL groundY, on the CPU. */
  const groundY = (px, pz) => {
    const cx = Math.max(-HALF[0], Math.min(HALF[0], px)), cz = Math.max(-HALF[1], Math.min(HALF[1], pz));
    const u = (cx + HALF[0]) / (2 * HALF[0]), v = (cz + HALF[1]) / (2 * HALF[1]);
    const rise = a[ident[identAt(u, v)] * 4 + 2];
    const dome = LID.dome * (1 - (px / LID.rim.halfW) ** 2) * (1 - (pz / LID.rim.halfH) ** 2);
    const e = (1 - smooth(HALF[0] - LID.fade.from, HALF[0] - LID.fade.to, Math.abs(cx))) * (1 - smooth(HALF[1] - LID.fade.from, HALF[1] - LID.fade.to, Math.abs(cz)));
    return dome + sample(u, v) * SWELL * (.3 + .7 * rise) * e;
  };
  // The exported lid's own normal step. Not a mirror: the GPU lid normal (MAKIE_GROUND_FRAG_GLSL) differences the soft
  // and fine maps with its own steps, and adds the fine relief the glb does not carry.
  const GROUND_NORMAL_STEP = 1.5;
  const groundNormal = (x, z) => { const e = GROUND_NORMAL_STEP; return norm([groundY(x - e, z) - groundY(x + e, z), 2 * e, groundY(x, z - e) - groundY(x, z + e)]); };

  return {groundY, groundNormal};
}

/**
 * @param {{ward: string, parts: any[], soft: {data: Float32Array, sw: number, sh: number}, ident: Uint8Array,
 *   mw: number, mh: number, a: Float32Array, b: Float32Array, box: {data: Float32Array, lidTop: number, opaque: number}}} pose
 * @returns {THREE.Scene}
 */
export function plateScene(doc, pose) {
  const {ident, mw, mh, box} = pose;
  const {groundY, groundNormal} = poseKit(pose);

  const scene = new THREE.Scene();
  const physical = (spec, extra = {}) => new THREE.MeshPhysicalMaterial({
    name: spec.name, color: spec.color, metalness: spec.metalness, roughness: spec.roughness,
    clearcoat: spec.clearcoat ?? 0, clearcoatRoughness: spec.clearcoatRoughness ?? 0,
    ...(spec.emissive ? {emissive: spec.emissive, emissiveIntensity: 2} : {}), side: THREE.DoubleSide, ...extra,
  });
  const geometry = (positions, normals, uvs) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    if (uvs) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return g;
  };

  // The lid's ground: the box's lid-top grid raised by groundY, coloured per material from the ident map.
  const [lidTop] = [...sliceBox(box.data, 0, box.lidTop).values()];
  const gp = [], gn = [], gu = [];
  for (let i = 0; i < lidTop.position.length; i += 3) {
    const x = lidTop.position[i], z = lidTop.position[i + 2];
    gp.push(x, groundY(x, z), z); gn.push(...groundNormal(x, z));
    gu.push(Math.min(1, Math.max(0, (x + HALF[0]) / (2 * HALF[0]))), Math.min(1, Math.max(0, (z + HALF[1]) / (2 * HALF[1]))));
  }
  const paint = doc.createElement('canvas'); paint.width = mw; paint.height = mh;
  const pctx = paint.getContext('2d'), img = pctx.createImageData(mw, mh);
  const rgb = hex => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16));
  for (let i = 0; i < mw * mh; i++) {
    const [r, g, bl] = rgb(MAT_LOOK[ident[i * 2 + 1]]?.refColour ?? MAT_LOOK[MAT.ground].refColour);
    img.data.set([r, g, bl, 255], i * 4);
  }
  pctx.putImageData(img, 0, 0);
  const groundMap = new THREE.CanvasTexture(paint); groundMap.colorSpace = THREE.SRGBColorSpace; groundMap.flipY = false;
  // Nashiji is gold dust sunk in amber lacquer, not sheet gold: a deep amber tint over the colour map, the dust only
  // partly metal, and the polished coat on top (a fully metal ground turned the whole box into one sheet of gold).
  scene.add(new THREE.Mesh(geometry(gp, gn, gu), physical({name: 'ground-nashiji', color: '#c8945a', metalness: .6, roughness: .45, clearcoat: 1, clearcoatRoughness: .04}, {map: groundMap})));

  // The rest of the box (walls, rim, tray), as it stands.
  for (const [id, slice] of sliceBox(box.data, box.lidTop, box.opaque)) {
    const spec = BOX_MATERIALS[id];
    if (!spec) continue;
    scene.add(new THREE.Mesh(geometry(slice.position, slice.normal, slice.uv), physical(spec)));
  }

  return scene;
}

/** Builds the scene and hands the browser a .glb download. Resolves to the file's size in bytes. */
export async function downloadPlateGlb(doc, pose) {
  const scene = plateScene(doc, pose);
  const buffer = await new GLTFExporter().parseAsync(scene, {binary: true});
  const blob = new Blob([/** @type {ArrayBuffer} */(buffer)], {type: 'model/gltf-binary'});
  const link = doc.createElement('a');
  link.href = URL.createObjectURL(blob); link.download = `kyoto-${pose.ward}.glb`;
  doc.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  return blob.size;
}
