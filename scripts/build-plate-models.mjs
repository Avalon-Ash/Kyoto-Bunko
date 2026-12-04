// Rebuild with node scripts/build-plate-models.mjs [path/to/forma.mjs] (Forma 0.4.2).
import {execFileSync} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const cli = process.argv[2] ?? process.env.FORMA_CLI ?? 'C:/Git/_ext/forma-3d/bin/forma.mjs';
const directory = new URL('../src/studies/toji/plate/models/', import.meta.url);
const source = readFileSync(new URL('phoenix.forma', directory), 'utf8');
const workspace = mkdtempSync(join(tmpdir(), 'plate-forma-'));
const object = join(workspace, 'piece.obj');
const pieces = [];

// Rake the ornament forward, keeping the entire underside of the plinth on the ridge line.
// The carrier's hinge subsequently raises the entire pavilion together.
const pitch = 20 * Math.PI / 180;
function plateAxes([x, y, z]) {
  return [x, z * Math.tan(pitch) - y, -z];
}
const rounded = vector => vector.map(v => Number(v.toFixed(5)));
function convert(obj, material) {
  const vertices = [], normals = [], indices = [];
  for (const line of obj.split(/\r?\n/)) {
    const [type, ...values] = line.trim().split(/\s+/);
    if (type === 'v') {
      vertices.push(rounded(plateAxes(values.map(Number))));
      normals.push([0, 0, 0]);
    }
    if (type !== 'f') continue;
    // Forma exports convex caps and side quads on these lofts and primitives.
    const face = values.map(value => Number(value.split('/')[0]) - 1);
    for (let i = 1; i < face.length - 1; i++) {
      const tri = [face[0], face[i], face[i + 1]];
      const [a, b, c] = tri.map(j => vertices[j]);
      const u = b.map((v, j) => v - a[j]), v = c.map((n, j) => n - a[j]);
      const n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
      if (Math.hypot(...n) < 1e-8) continue;
      indices.push(...tri);
      for (const j of tri) for (let axis = 0; axis < 3; axis++) normals[j][axis] += n[axis];
    }
  }
  // A projected hull per solid supplies the picking map with small, stable polygons.
  const sorted = vertices.map((_, i) => i).sort((a,b) => vertices[a][0]-vertices[b][0] || vertices[a][2]-vertices[b][2]);
  function chain(order) {
    const side = [];
    for (const index of order) {
      const c = vertices[index];
      while (side.length >= 2) {
        const a = vertices[side.at(-2)], b = vertices[side.at(-1)];
        if ((b[0]-a[0])*(c[2]-a[2]) > (b[2]-a[2])*(c[0]-a[0])) break;
        side.pop();
      }
      side.push(index);
    }
    side.pop();
    return side;
  }
  const outline = [...chain(sorted), ...chain(sorted.reverse())];
  return {material, vertices, outline, normals: normals.map(n => rounded(n.map(v => v / Math.hypot(...n)))), indices};
}

try {
  // The CLI exports the last assigned solid. Each named piece is independently watertight.
  for (const block of source.split(/\r?\n\s*\r?\n/)) {
    const match = block.match(/^# mesh (\w+)\r?\n([\s\S]+)/m);
    if (!match) continue;
    execFileSync(process.execPath, [cli, 'eval', '--strict', '--out', object, '-'], {input: match[2]});
    pieces.push(convert(readFileSync(object, 'utf8'), match[1]));
  }
  const triangles = pieces.reduce((sum, p) => sum + p.indices.length / 3, 0);
  if (!triangles || pieces.some(p => !p.indices.length || p.normals.flat().some(v => !Number.isFinite(v)))) throw Error('Invalid phoenix geometry');
  const header = '// 由腳本產生、不要手改。重建：node scripts/build-plate-models.mjs\n';
  const target = new URL('phoenix-mesh.js', directory);
  const output = header + 'export const phoenixMesh = [\n' + pieces.map(p => JSON.stringify(p)).join(',\n') + '\n];\n';
  if (!existsSync(target) || readFileSync(target, 'utf8') !== output) writeFileSync(target, output);
  console.log(`phoenix: ${pieces.length} pieces, ${triangles} triangles`);
} finally {
  rmSync(workspace, {recursive: true, force: true});
}
