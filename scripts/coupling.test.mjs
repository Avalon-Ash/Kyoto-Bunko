// Coupling audit fences: check source locations that previously duplicated the production values.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const code = src => src.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ' ');

// Use the numeric token's value, so scientific notation, zero padding and JS radix/separator forms count too.
const digits = String.raw`\d(?:_?\d)*`;
const number = String.raw`(?<![\w.$])(?:0[xX][\da-fA-F](?:_?[\da-fA-F])*|0[bB][01](?:_?[01])*|0[oO][0-7](?:_?[0-7])*|(?:${digits}(?:\.(?:${digits})?)?|\.${digits})(?:[eE][+-]?${digits})?)(?![\w.$])`;
const literal = value => ({source: `(${number})`, value});

/** Match numeric tokens in a specific syntactic location and compare their values. */
function numeric(...pieces) {
  const expected = pieces.filter(piece => typeof piece !== 'string');
  const pattern = new RegExp(pieces.map(piece => typeof piece === 'string' ? piece : piece.source).join(''), 'g');
  return src => [...src.matchAll(pattern)].some(match => expected.every(
    ({value}, i) => value === undefined || Number(match[i + 1].replaceAll('_', '')) === value,
  ));
}

function fence(id, paths, detects, caught, passed) {
  test(`coupling #${id}: former consumers have no inline copy`, () => {
    for (const path of paths) assert.ok(!detects(code(read(path))), path);
  });
  test(`coupling #${id}: fence catches duplicates and allows other code`, () => {
    for (const src of caught) assert.ok(detects(code(src)), `missed: ${src}`);
    for (const src of passed) assert.ok(!detects(code(src)), `false match: ${src}`);
    for (const src of caught) {
      assert.ok(!detects(code(`/* ${src} */`)), `block comment: ${src}`);
      assert.ok(!detects(code(`// ${src}`)), `line comment: ${src}`);
    }
  });
}

const toji = 'src/studies/toji/';
const pack = toji + 'plate/three-pack.js';
const renderer = toji + 'plate/three-renderer.js';

// Any literal here would freeze the total, regardless of the current cabinet count.
fence(13, [toji + 'study.js', toji + 'study-chrome.js'],
  numeric(String.raw`\.textContent\s*=\s*\x60[^\r\n]*\}\s*/\s*`, literal(undefined), String.raw`\s*\x60`),
  ['.textContent = `${number} / 12`', '.textContent=`${name} - ${index} / 1.2e1`'],
  ['.textContent = `${index} / ${CABINETS.length}`', 'const mean = total / 12;']);

const rgb = (color, constructor = '\\bvec3') => numeric(
  constructor + '\\(\\s*', literal(color[0]), '\\s*,\\s*', literal(color[1]), '\\s*,\\s*', literal(color[2]), '\\s*\\)',
);
const {M_LUMA} = await import('../src/studies/toji/plate/three-pack.js');
fence(14, [pack], rgb(M_LUMA),
  ['vec3(' + M_LUMA.join(',') + ')', 'vec3(' + M_LUMA.map(v => v.toExponential()).join(', ') + ')'],
  ['${lumaGlsl}', 'vec3(' + [M_LUMA[0], M_LUMA[1], M_LUMA[2] + 1].join(',') + ')']);

const {FEEL} = await import('../src/studies/toji/feel.js');
const trailCount = literal(FEEL.trailMaxPoints);
const trailCopies = [
  numeric('uTrails\\s*\\[\\s*', trailCount, '\\s*\\]'),
  numeric('for\\s*\\([^;]*;\\s*i\\s*<\\s*', trailCount, '\\s*;'),
  numeric('const\\s+trails\\s*=\\s*Array\\.from\\(\\s*\\{\\s*length:\\s*', trailCount),
];
fence(4, [pack, renderer], src => trailCopies.some(detect => detect(src)),
  ['uniform vec3 uTrails[' + FEEL.trailMaxPoints + '];',
    'for (let i = 0; i < ' + FEEL.trailMaxPoints.toExponential() + '; i++) {}',
    'const trails = Array.from({length: 0x' + FEEL.trailMaxPoints.toString(16) + '});'],
  ['uniform vec3 uTrails[${FEEL.trailMaxPoints}];',
    'for (let i = 0; i < trails.length; i++) {}', 'const channels = Array.from({length: ' + FEEL.trailMaxPoints + '});']);

const {AGE_COLORS} = await import('../src/studies/toji/plate/mat.js');
const agedColors = [...Object.values(AGE_COLORS.silver), AGE_COLORS.ground];
const agedCopies = agedColors.map(color => rgb(color));
fence(5, [pack, renderer], src => agedCopies.some(detect => detect(src)),
  agedColors.map(color => 'vec3(' + color.map(v => v.toExponential()).join(', ') + ')'),
  ['${glslCompactVec3(AGE_COLORS.ground)}', 'vec3(' + AGE_COLORS.ground.map(v => v + 1).join(',') + ')']);

const {BASE_HALF} = await import('../src/studies/toji/view.js');
const halves = Object.values(BASE_HALF);
const frameCopies = halves.flatMap(half => [half, half * 2, half * 4]).map(v => numeric(literal(v)));
fence(10, [toji + 'plate/static-layout.js', 'scripts/plate-fallback-shots.mjs',
  'scripts/bunko-zoom.test.mjs', 'scripts/static-plate.test.mjs', 'scripts/toji-study.test.mjs'],
src => frameCopies.some(detect => detect(src)),
halves.flatMap(half => ['Math.max(' + half.toExponential() + ', h * aspect)', 'Math.round(' + half * 2 + '.00 * SCALE)']),
['Math.max(BASE_HALF.w, BASE_HALF.h * aspect)', 'Math.round(REF_W * SCALE)']);
fence('10 view', [toji + 'view.js'], numeric('Math\\.max\\(\\s*', literal(BASE_HALF.w), '\\s*,\\s*', literal(BASE_HALF.h), '\\s*\\*'),
  ['Math.max(' + BASE_HALF.w + ', ' + BASE_HALF.h + '.0 * aspect)'],
  ['Math.max(BASE_HALF.w, BASE_HALF.h * aspect)']);

const {PART_VERTEX} = await import('../src/studies/toji/plate/mesh-geometry.js');
const {BOX_VERTEX} = await import('../src/studies/toji/plate/box.js');
const partStride = literal(PART_VERTEX.stride), boxStride = literal(BOX_VERTEX.stride);
const vertexCopies = [
  numeric('InterleavedBuffer\\(\\s*data\\s*,\\s*', partStride),
  // The width and offset pair identifies one of the interleaved attributes.
  ...['position', 'normal', 'uv', 'owner', 'style'].map((field, i, fields) => numeric(
    'InterleavedBufferAttribute\\(\\s*buffer\\s*,\\s*',
    literal((PART_VERTEX[fields[i + 1]] ?? PART_VERTEX.stride) - PART_VERTEX[field]),
    '\\s*,\\s*', literal(PART_VERTEX[field]), '\\s*\\)',
  )),
  numeric('(?:data|buf|mesh)\\.length\\s*[/%]\\s*', partStride),
  numeric('\\b(?:i|at)\\s*\\+=\\s*', partStride, '\\s*[;)]'),
  numeric('\\*\\s*', partStride, '\\s*\\+\\s*', literal(PART_VERTEX.birdFlag)),
  numeric('subarray\\(\\s*', literal(PART_VERTEX.owner), '\\s*,\\s*', literal(PART_VERTEX.style), '\\s*\\)'),
  numeric('subarray\\(\\s*', literal(PART_VERTEX.style), '\\s*,\\s*', partStride, '\\s*\\)'),
  numeric('(?:\\bBOX_STRIDE|\\bSTRIDE)\\s*=\\s*', boxStride),
  numeric('(?:out|strands)\\.length\\s*/\\s*', boxStride),
  numeric('\\*\\s*', boxStride, '\\s*\\+\\s*', literal(BOX_VERTEX.mat)),
  numeric('\\bv\\s*\\*\\s*(?:BOX_)?STRIDE\\s*,\\s*mat\\s*=\\s*data\\[i\\s*\\+\\s*', literal(BOX_VERTEX.mat)),
];
fence(8, [toji + 'plate/mesh-geometry.js', pack, renderer, toji + 'plate/box.js', toji + 'plate/cord.js',
  toji + 'plate/clip-probe.js', toji + 'plate/export-glb.js', toji + 'plate/limbs.js', 'scripts/plate.test.mjs'],
src => vertexCopies.some(detect => detect(src)),
['new THREE.InterleavedBuffer(data, 0x' + PART_VERTEX.stride.toString(16) + ')',
  'v.subarray(' + PART_VERTEX.owner.toExponential() + ', ' + PART_VERTEX.style + ')',
  'packed[(at + v) * ' + PART_VERTEX.stride + ' + ' + PART_VERTEX.birdFlag + '.0] = 1',
  'const BOX_STRIDE = ' + BOX_VERTEX.stride.toExponential(),
  'const i = v * BOX_STRIDE, mat = data[i + ' + BOX_VERTEX.mat + ']'],
['new THREE.InterleavedBuffer(data, PART_VERTEX.stride)', 'const n = strands.length / BOX_VERTEX.stride',
  'const radius = width / ' + PART_VERTEX.stride, 'v.subarray(owner, style)']);

const {GRAIN_UV_OFFSET, GRAIN_UV_THRESHOLD} = await import('../src/studies/toji/plate/three-pack.js');
const grainCopies = [
  src => /\bchunk\.mat\s*[!=]=+\s*MAT\.gold\b|\bMAT\.gold\s*[!=]=+\s*chunk\.mat\b/.test(src),
  numeric('out\\[[^\\]]+\\]\\s*=\\s*', literal(GRAIN_UV_OFFSET), '\\s*\\+'),
  numeric('vKyotoUv\\.x\\s*-\\s*', literal(GRAIN_UV_OFFSET)),
  numeric('step\\(\\s*', literal(GRAIN_UV_THRESHOLD), '\\s*,\\s*vKyotoUv\\.x\\b'),
];
fence(7, [pack], src => grainCopies.some(detect => detect(src)),
  ['if (chunk.mat !== MAT.gold) return chunk;', 'out[i + u] = ' + GRAIN_UV_OFFSET.toExponential() + ' + across',
    'vKyotoUv.x - ' + GRAIN_UV_OFFSET + '.', 'step(' + GRAIN_UV_THRESHOLD + '.0, vKyotoUv.x)'],
  ['hasLeafGrain(lookOf(chunk.mat).mesh)', 'out[i + u] = GRAIN_UV_OFFSET + across',
    'step(' + GRAIN_UV_THRESHOLD.toExponential() + ', vKyotoUv.y)']);

const {COAT, COAT_GLSL, DENSITY, MAKIE_GROUND_PARS_GLSL, MAKIE_GROUND_FRAG_GLSL, MAKIE_MIST_FRAG_GLSL} =
  await import('../src/studies/toji/plate/three-pack.js');
const edgeValues = [...COAT.edgeWidth, ...Object.values(COAT.edgeNoise)];
const edgeExpression = (width, extra, base, amp, frequency, phase) => [
  '\\(\\s*', width, '\\s*\\+\\s*', extra, '\\s*\\*\\s*uAge\\s*\\)\\s*\\*\\s*\\(\\s*', base,
  '\\s*\\+\\s*', amp, '\\s*\\*\\s*mVnoise\\(\\s*(?:kp|vKyotoUv)\\s*\\*\\s*', frequency, '\\s*\\+\\s*', phase, '\\s*\\)\\s*\\)',
];
const edgeCopy = numeric(...edgeExpression(...edgeValues.map(literal)));
const edgeSample = (values, uv) => {
  const [width, extra, base, amp, frequency, phase] = values;
  return '(' + width + '+' + extra + '*uAge)*(' + base + '+' + amp + '*mVnoise(' + uv + '*' + frequency + '+' + phase + '))';
};
const roundedInjection = src => /\.toFixed\s*\(/.test(src);
fence(6, [pack], src => edgeCopy(src) || roundedInjection(src),
  [edgeSample(edgeValues.map(x => x.toExponential()), 'kp'), edgeSample(edgeValues, 'vKyotoUv'), 'COAT.sunkGain.toFixed(3)'],
  ['${coatEdgeWidthGlsl("kp")}', edgeSample(edgeValues, 'otherUv'), 'glslFloat(COAT.sunkGain)']);

test('coupling #6: each coat and density literal round-trips to its source value', () => {
  const scalar = (src, name, prefix = '') => {
    const match = src.match(new RegExp('\\b' + name + '=' + prefix + '(' + number + ')'));
    assert.ok(match, name);
    return match[1];
  };
  for (const [name, v] of Object.entries({
    K_COAT_RN2: COAT.index * COAT.index, K_COAT_GS: COAT.sunkGain, K_COAT_GT: COAT.topGain,
  })) assert.equal(Number(scalar(COAT_GLSL, name, name === 'K_COAT_RN2' ? '1\\./\\(' : '')), v, name);
  for (const [name, v] of Object.entries({M_DENS_MORE: DENSITY.more, M_DENS_LESS: DENSITY.less})) {
    assert.equal(Number(scalar(MAKIE_GROUND_PARS_GLSL, name)), v, name);
  }
  for (const [name, rgb] of Object.entries({AS: COAT.sunk, AE: COAT.edge, AT: COAT.top, AF: COAT.faint})) {
    const match = COAT_GLSL.match(new RegExp('K_COAT_' + name + '=-log\\(vec3\\(([^)]+)\\)\\)'));
    assert.ok(match, name);
    const values = match[1].split(',');
    assert.equal(values.length, rgb.length, name);
    for (const [i, v] of rgb.entries()) assert.equal(Number(values[i]), v, name + '[' + i + ']');
  }
  const width = new RegExp(edgeExpression(...edgeValues.map(() => '(' + number + ')')).join(''));
  for (const [name, src] of Object.entries({ground: MAKIE_GROUND_FRAG_GLSL, mist: MAKIE_MIST_FRAG_GLSL})) {
    const match = src.match(width);
    assert.ok(match, name + ' inlines the coat edge');
    for (const [i, v] of edgeValues.entries()) assert.equal(Number(match[i + 1]), v, name + ' edge component ' + i);
  }
});
