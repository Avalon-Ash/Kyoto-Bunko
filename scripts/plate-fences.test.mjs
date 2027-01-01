// Scope fences and range fences for the plate (ADR 0014): tests that pin the current scope or a plan's numbers.
// They are expected to move when the plan or the scope moves; a change that moves one is not a behaviour change.
// The behaviour tests are in scripts/plate.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {PLATES, preparePlate} from '../src/studies/toji/plate/parts.js';
import {KIND, MAT} from '../src/studies/toji/plate/vocab.js';
import {dohaWards, nineWards, flatWards, GROUND_SHARE} from './lib/plate-test-helpers.mjs';
import {measureDoha} from './plate-doha-measure.mjs';

// Doha (docs/plans/2026-11-16-doha.md §4.3, §10): the pieces of the two pilot wards stay inside the plan's numbers. Range fences; they move when the plan does.
// V4 §5.2: each cluster is one rock-* part, including any smaller lobes in that cluster.
const rockTotals = {
  W_FUSHIMI: 3, W_NAKAGYO: 3, W_HIGASHIYAMA: 0, W_KITA: 0, W_MINAMI: 3, // Higashiyama hangs above a valley of crowns: no ground to set a stone on; the stones of Kyoko-chi are its two islands
  W_UKYO: 0, // the river between two shores: its folds are land
  W_SAKYO: 1, W_YAMASHINA: 0, W_NISHIKYO: 1, W_KAMIGYO: 0, W_SHIMOGYO: 0, // Kamigyo is the raked court: gravel, no stones
};
/** The share of the bare lacquer that is one field. Arashiyama's is two, the sky and the river, with the far shore and the bridge between them (docs/plans/2026-12-31-ward-compositions.md);
 * Yamashina's is parted by the stairs. */
const BARE_IN_ONE = {W_UKYO: 45, W_YAMASHINA: 35};
/** How many shore pieces a ward with a mountain has: [fewest, most]. Kyoko-chi has the bank one stands on and the one under the pavilion, and open water between. */
const SHORE_PIECES = {W_KITA: [2, 2]}, SHORE_PIECES_COMMON = [4, 11];
for (const ward of dohaWards) test(`doha: ${ward} pieces keep the composition numbers`, () => {
  const m = measureDoha(ward);
  // Nakagyo is one shore of four long banks (plan §11.2): the cluster, piece-count, size and straight-run ranges are for the scattered wards.
  const shore = ward === 'W_NAKAGYO' || nineWards.has(ward);
  if (!shore) assert.ok(m.clusters >= 2 && m.clusters <= 4, `clusters ${m.clusters}`);
  if (!shore) for (const [c, n] of Object.entries(m.piecesPerCluster)) assert.ok(m.farClusters.includes(c) || n >= 3 && n <= 7, `${c}: ${n} pieces`);
  else if (!nineWards.has(ward)) assert.ok(m.pieces >= 2 && m.pieces <= 4, `shore pieces ${m.pieces}`);
  else if (flatWards[ward]) assert.ok(m.pieces >= flatWards[ward][0] && m.pieces <= flatWards[ward][1] && m.farHeads === 0, `shore pieces ${m.pieces}, mountain heads ${m.farHeads}`);
  else if (ward === 'W_HIGASHIYAMA') assert.ok(m.farHeads === 2 && m.pieces === m.farHeads, `mountain heads ${m.farHeads}, and no shore: below the stage is the valley (${m.pieces - m.farHeads})`);
  else if (ward === 'W_YAMASHINA') assert.ok(m.farClusters.length === 2 && m.pieces === m.farHeads, `the hills and the weeping cherry are sprinkled far off, and there is no shore (${m.pieces - m.farHeads})`);
  else assert.ok(m.farHeads >= 1 && m.farHeads <= 2 && m.pieces - m.farHeads >= (SHORE_PIECES[ward] ?? SHORE_PIECES_COMMON)[0] && m.pieces - m.farHeads <= (SHORE_PIECES[ward] ?? SHORE_PIECES_COMMON)[1], `mountain heads ${m.farHeads} and shore pieces ${m.pieces - m.farHeads}`);
  for (const [c, n] of Object.entries(m.rocksPerCluster)) assert.ok(n <= 5, `${c}: ${n} rocks`);
  assert.equal(m.rocks, rockTotals[ward], `${ward} rock count`);
  if (!shore) assert.ok(m.largestPiece <= 4, // of the shores: a mountain is one picture (docs/adr/0035)
    `largest piece ${m.largestPiece}%`);
  assert.ok(m.piecesAndRocksShare >= (GROUND_SHARE[ward]?.atLeast ?? (flatWards[ward] ? 12 : nineWards.has(ward) ? 15 : 20)) && m.piecesAndRocksShare <= (GROUND_SHARE[ward]?.taken ?? (flatWards[ward] ? 30 : 35)), `taken ${m.piecesAndRocksShare}%`);
  assert.ok(m.bareShare >= (GROUND_SHARE[ward]?.bare ?? 35) && m.bareConnectedShare >= (BARE_IN_ONE[ward] ?? 70), `bare ${m.bareShare}%, connected ${m.bareConnectedShare}%`);
  if (!shore) assert.ok(m.silverPieces >= 33.3, `silver ${m.silverPieces}% (far mountains excepted)`);
  // A shore is never ruled; Kamigyo's one ground is a court laid by people, whose straight edges are the lid's and the galleries' feet.
  if (ward !== 'W_KAMIGYO' && (!shore || nineWards.has(ward))) assert.ok((nineWards.has(ward) ? m.longestStraightPieces : m.longestStraight) <= 30, `straight run ${nineWards.has(ward) ? m.longestStraightPieces : m.longestStraight}`);
  const {parts} = preparePlate(PLATES[ward]());
  for (const id of ['palace-ground', 'inari-yama', 'ridge-far', 'bank-near', 'bank-gate']) assert.ok(!parts.some(p => p.id === id), `${ward} no longer has ${id}`);
});
test('Inari-yama is one far mountain: no rocks on it, and it lies flush', () => {
  const {parts} = preparePlate(PLATES.W_FUSHIMI());
  const heads = parts.filter(p => p.mat === MAT.toyamaGold || p.mat === MAT.toyamaBlue);
  assert.deepEqual(heads.map(p => p.id), ['range-far', 'inari']);
  for (const h of heads) assert.ok(h.relief.powder && h.relief.rise === 0, `${h.id} is sprinkled powder, not a raised body`);
  for (const r of parts.filter(p => p.kind === KIND.rock)) assert.ok(r.centre[1] > 20, `${r.id} is in the near land (z ${r.centre[1].toFixed(0)}), not on the mountain`);
});

test('scope fence: part counts per ward, and everything that stands is a relief piece', () => {
  // 2026-12-19 (docs/adr/0035): the drawn forms gave way to pictures' height maps; one picture is one part, or one per storey of a tower.
  const expectedCounts = {W_MINAMI: 28, W_FUSHIMI: 28, W_HIGASHIYAMA: 22, W_KITA: 18, W_UKYO: 24, W_NISHIKYO: 18, W_SAKYO: 17, W_KAMIGYO: 12, W_SHIMOGYO: 9, W_NAKAGYO: 20, W_YAMASHINA: 15};
  for (const [ward, build] of Object.entries(PLATES)) {
    const {parts, errors} = preparePlate(build());
    assert.deepEqual(errors, [], ward);
    assert.equal(parts.length, expectedCounts[ward], `${ward} part count`);
    for (const p of parts) assert.equal(Boolean(p.relief), p.layer > 0, `${ward} ${p.id}: the ground is drawn, the rest is a relief piece`);
  }
});

// Scope fence (docs/plans/2026-11-18-material-table.md, step 1): the ground shader's shared properties were moved from mat==N
// branches into MAT_LOOK. The predicates below are the ones the shader used at 56fc135, copied as JS; later steps update them.
test('material table: every predicate the ground shader used gives the same answer from MAT_LOOK, for every material id', async () => {
  const {MAT, MAT_LOOK} = await import('../src/studies/toji/plate/mat.js');
  const was = {
    // 19, the gold bank: 7 since Arashiyama (2026-12-31); at 15 its whole slope mirrored the window and read as cream paint.
    ch: m => m === 19 ? 7 : m === 20 ? 15 : (m === 23 || m === 24) ? 5 : (m === 21 || m === 22 || m === 12) ? 0 : 2.4,
    chRidge: m => m === 23 || m === 24,
    lh: m => m === 21 ? .15 : .7,
    coat: m => m === 1 ? 'sunk' : m === 6 ? 'half' : (m === 2 || m === 3 || m === 4) ? 'foot' : (m === 19 || m === 20 || m === 23 || m === 24) ? 'powder30'
      : (m === 21 || m === 22) ? 'powder35' : m === 12 ? 'waterEdge' : (m === 5 || m === 7 || m === 8 || m === 10 || m === 11) ? 'inlayEdge' : (m === 9 || m === 17) ? 'none' : 'top',
    density: m => m === 1 || m === 12 || (m >= 19 && m <= 22) || m === 23 || m === 24,
    flake: m => m === MAT.sandGold ? [.3, 5.2] : null,
    foil: m => m === 7 || m === 8,
    foilIsGold: m => m === 7,
    hill: m => m >= 2 && m <= 4,
    tier: m => m === 1 ? 'ground' : (m === 2 || m === 3 || m === 4 || m === 12 || (m >= 19 && m <= 24)) ? 'dense' : 'pattern',
    cloud: m => m === 3,
    recipe: m => ({1: 'ground', 2: 'hill', 3: 'hill', 4: 'gyobu', 5: 'gold', 6: 'hirame', 7: 'foil', 8: 'foil', 9: 'aogai', 10: 'sheet', 11: 'sheet', 12: 'ryusui',
      13: 'kasumi', 14: 'lacquer', 17: 'coral', 19: 'bank', 20: 'bank', 21: 'suhama', 22: 'suhama', 23: 'toyama', 24: 'toyama'})[m] ?? 'lamp',
    recipeIsGold: m => m === 7 || m === 10 || m === 19 || m === 21 || m === 23,
  };
  const last = Math.max(...Object.values(MAT));
  // The old shader's predicates (was) only knew ids 0..FROZEN_LAST. Later rows have no old answer to match.
  // Retired ids in that range (16 and 25–28) use the table's fallback row.
  const FROZEN_LAST = 28;
  assert.ok(last >= FROZEN_LAST, 'the table still covers every id the old shader knew');
  for (const id of Object.values(MAT)) assert.ok(MAT_LOOK[id], `MAT_LOOK has a row for material ${id}`);
  for (let m = 0; m <= FROZEN_LAST; m++) {
    const row = MAT_LOOK[m] ?? MAT_LOOK[0];
    for (const key of ['ch', 'chRidge', 'lh', 'coat', 'density', 'foil', 'hill', 'tier', 'cloud', 'recipe']) assert.equal(row[key], was[key](m), `material ${m}: ${key}`);
    if (['foil', 'sheet', 'bank', 'suhama', 'toyama'].includes(row.recipe)) assert.equal(row.tone === 'gold', was.recipeIsGold(m), `material ${m}: the recipe's metal`);
    assert.deepEqual(row.flakeD > 0 ? [row.flakeD, row.flakeCell] : null, was.flake(m), `material ${m}: large flakes`);
    if (row.foil) assert.equal(row.tone === 'gold', was.foilIsGold(m), `material ${m}: the foil's metal`);
  }
});

// Scope fence (docs/plans/2026-11-18-material-table.md, step 4a): doha.js reads DOHA_TONE from mat.js instead of branching on tone strings.
// Its other half (rock-mesh.js reads ROCK_LOOK) went with rock-mesh.js on 2026-11-23: no ward drew rock() any more.
test('material table: doha reads DOHA_TONE with valid MAT ids', async () => {
  const {readFileSync} = await import('node:fs');
  const {MAT, DOHA_TONE} = await import('../src/studies/toji/plate/mat.js');
  const dohaSrc = readFileSync(new URL('../src/studies/toji/plate/doha.js', import.meta.url), 'utf8');

  assert.equal(/\btone\s*(?:===?|!==?)\s*['"]/.test(dohaSrc), false, 'doha.js does not compare tone against a string literal');
  assert.equal(/['"][^'"]*['"]\s*(?:===?|!==?)\s*tone\b/.test(dohaSrc), false, 'doha.js does not compare a string literal against tone');

  const matIds = new Set(Object.values(MAT));
  for (const [kind, tones] of Object.entries(DOHA_TONE)) {
    for (const [tone, spec] of Object.entries(tones)) {
      assert.ok(matIds.has(spec.mat), `DOHA_TONE.${kind}.${tone}.mat (${spec.mat}) is a registered MAT id`);
    }
  }
});

// Scope fence (docs/plans/2026-11-18-material-table.md, step 3): three-renderer.js read a raised surface's look from its name
// (spec.name === '…'); now it reads the columns of mat.js meshLook. The predicates below are the ones it used at 0b44c2c, copied
// as JS: every part material, every piece of the box and the lid must give the same answer from the columns.
test('material table: the renderer shader choices read the mesh columns and give the answers the names gave', async () => {
  const {readFileSync} = await import('node:fs');
  const {MATERIALS, BOX_MATERIALS, GROUND_LID} = await import('../src/studies/toji/plate/three-pack.js');
  const {MESH_COAT} = await import('../src/studies/toji/plate/mat.js');
  const papers = ['paper', 'edges', 'clove', 'indigo']; // the last three came with the scrolls and papers of contents.js, 2026-12-29
  const was = {
    lacq: n => n === 'lacquer', coat: n => !papers.includes(n), shine: n => ![...papers, 'cord', 'silver'].includes(n), // silver since 2026-12-29: raised powder is ground bare, with no lacquer over it (docs/adr/0045)
    cls: n => n === 'inner' || n === 'tray' ? 0 : ['aogai', 'coral', 'rankaku', 'sakuragai'].includes(n) ? 2 : 1, // the last two came later, as inlays of the same class
    woodSilver: n => n === 'silver',
  };
  const all = [...Object.values(MATERIALS).map(s => [s, true]), ...Object.values(BOX_MATERIALS).map(s => [s, false]), [GROUND_LID, false]];
  for (const [s, isPart] of all) {
    const n = s.name;
    assert.equal(s.coat !== 'none', was.coat(n), `${n}: coated`);
    if (s.coat !== 'none') assert.equal(MESH_COAT[s.coat], was.cls(n), `${n}: coat class`);
    assert.equal(s.shine, was.shine(n), `${n}: takes the coat's shine`);
    if (!isPart) continue; // the rest only apply to what stands on the lid
    assert.equal(s.shinnuri, was.lacq(n), `${n}: shin-nuri`);
    assert.equal(s.wood === 'silver', was.woodSilver(n), `${n}: silver wood`);
  }
  for (const [s] of all) for (const [k, kinds] of /** @type {['coat' | 'wood', string[]][]} */ ([['coat', [...Object.keys(MESH_COAT), 'none']], ['wood', ['gold', 'silver']]]))
    assert.ok(kinds.includes(s[k]), `${s.name}.${k} is one of ${kinds}`);
  const src = readFileSync(new URL('../src/studies/toji/plate/three-renderer.js', import.meta.url), 'utf8');
  assert.deepEqual(src.match(/spec\.name\s*(===?|!==?)|\.test\(spec\.name\)/g) ?? [], [], 'the renderer does not branch on a material name');
});

test('camera: the home camera is written once, in plate/camera.js (chain-3 P1)', async () => {
  const {readdirSync, readFileSync} = await import('node:fs');
  const {EYE, TARGET, FAR} = await import('../src/studies/toji/plate/camera.js');
  // Every script under src/studies/toji and every test, except camera.js. The patterns are built from the constants, so this file does
  // not match itself: the eye or target as an array literal, and the far plane as a bare number.
  const vec = v => new RegExp(`\\[\\s*${v.join('\\s*,\\s*')}\\s*\\]`), far = new RegExp(`\\b${FAR}\\b`);
  const toji = (await import('node:url')).fileURLToPath(new URL('../src/studies/toji/', import.meta.url));
  const files = [
    ...readdirSync(toji, {recursive: true, encoding: 'utf8'}).filter(f => /\.(js|ts)$/.test(f) && f.replace(/\\/g, '/') !== 'plate/camera.js').map(f => `src/studies/toji/${f.replace(/\\/g, '/')}`),
    ...readdirSync(new URL('.', import.meta.url)).filter(f => f.endsWith('.test.mjs')).map(f => `scripts/${f}`)];
  assert.ok(files.length > 40, `scanned ${files.length} files`);
  for (const f of files) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    for (const [re, what] of /** @type {[RegExp, string][]} */ ([[vec(EYE), 'eye'], [vec(TARGET), 'target'], [far, 'far plane']])) assert.doesNotMatch(src, re, `${f} writes the ${what} itself`);
  }
});

test('age: the Hatsune year is written once; the calibration age is fixed while the slider top follows the year (chain-3 P2)', async () => {
  const {readFileSync} = await import('node:fs');
  const {HATSUNE_MADE, CALIBRATION_YEARS, hatsuneAge} = await import('../src/studies/toji/plate/age.js');
  // 2026 here is the calibration year written a second time on purpose: the fence pins it (plate/age.js CALIBRATED_IN).
  assert.equal(hatsuneAge(2026), CALIBRATION_YEARS);
  assert.equal(hatsuneAge(2027), CALIBRATION_YEARS + 1, 'the slider top grows a year a year; the calibration does not');
  assert.equal(hatsuneAge(HATSUNE_MADE), 0);
  // Every script under src/studies/toji except age.js; the pattern is built from the constant, so this file does not match itself.
  const {readdirSync} = await import('node:fs');
  const toji = (await import('node:url')).fileURLToPath(new URL('../src/studies/toji/', import.meta.url)), year = new RegExp(`(?<![\\d.])${HATSUNE_MADE}(?![\\d.])`);
  const files = readdirSync(toji, {recursive: true, encoding: 'utf8'}).map(f => f.replace(/\\/g, '/')).filter(f => /\.(js|ts)$/.test(f) && f !== 'plate/age.js');
  assert.ok(files.length > 40, `scanned ${files.length} files`);
  for (const f of files) assert.doesNotMatch(readFileSync(new URL(`../src/studies/toji/${f}`, import.meta.url), 'utf8'), year, `${f} writes the year itself`);
});

/** The text between the bracket at `at` and its partner, and where that partner is. @param {string} text @param {number} at */
function bracketed(text, at) {
  const [open, shut] = text[at] === '(' ? '()' : '{}';
  let depth = 0, end = at;
  do { if (text[end] === open) depth++; else if (text[end] === shut) depth--; end++; } while (depth);
  return {inside: text.slice(at + 1, end - 1), end};
}

// On D3D a loop that samples by implicit derivatives has every branch around it flattened: each pixel then runs all of them. It cost an integrated
// GPU two thirds of its frame (docs/plans/2026-12-26-lid-programs.md). mEdgeOut stays the one exception: with explicit levels the lid takes
// over a second longer to compile, and the branches round it are cheap ones since the border has a program of its own.
test('the lid and the walls sample by implicit derivatives in no loop but mEdgeOut', async () => {
  const pack = await import('../src/studies/toji/plate/three-pack.js');
  const {patchLidPars, patchWallPars, patchWallRoom} = await import('../src/studies/toji/plate/room-env.js');
  const glsl = [patchLidPars(pack.MAKIE_GROUND_PARS_GLSL), `void lidMain(){${pack.MAKIE_GROUND_FRAG_GLSL}}`, `void borderMain(){${pack.MAKIE_BORDER_FRAG_GLSL}}`, patchWallPars(pack.BOX_SIDE_PARS_GLSL), `void wallMain(){${patchWallRoom(pack.BOX_SIDE_FRAG_GLSL)}}`]
    .join('\n').replace(/\/\/[^\n]*/g, '');
  const bodies = new Map([...glsl.matchAll(/\b(?:void|bool|int|float|vec[234]|ivec2|mat[23]|MChip)\s+(\w+)\s*\([^()]*\)\s*\{/g)].map(m => [m[1], bracketed(glsl, m.index + m[0].length - 1).inside]));
  assert.ok(bodies.has('mEdgeOut') && bodies.has('mChipAt') && bodies.has('lidMain'), 'the functions are found');
  const implicit = new Set(['texture', 'texture2D', 'fwidth', 'dFdx', 'dFdy']);
  const calls = (/** @type {string} */ text) => [...text.matchAll(/\b(\w+)\s*\(/g)].some(m => implicit.has(m[1]));
  for (let before = -1; before !== implicit.size;) { before = implicit.size; for (const [name, body] of bodies) if (calls(body)) implicit.add(name); }
  const offenders = [];
  for (const [name, body] of bodies) for (const m of body.matchAll(/\bfor\s*\(/g)) {
    const {end} = bracketed(body, m.index + m[0].length - 1), rest = body.slice(end).trimStart();
    if (calls(rest[0] === '{' ? bracketed(rest, 0).inside : rest.slice(0, rest.indexOf(';')))) offenders.push(name);
  }
  assert.deepEqual([...new Set(offenders)], ['mEdgeOut']);
});

test('the lid\'s two programs share its pixels: one discards what the other keeps', async () => {
  const {MAKIE_GROUND_FRAG_GLSL, MAKIE_BORDER_FRAG_GLSL} = await import('../src/studies/toji/plate/three-pack.js');
  const field = /if\((.+)\)discard;/.exec(MAKIE_GROUND_FRAG_GLSL)?.[1], border = /if\(!\((.+)\)\)discard;/.exec(MAKIE_BORDER_FRAG_GLSL)?.[1];
  assert.ok(field?.includes('LID_PICTURE'));
  assert.equal(field, border);
});
