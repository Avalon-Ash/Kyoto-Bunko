// The page half of scripts/perf-engine.mjs: wraps WebGL2 before any page script runs, so the production build can be measured
// without touching src/. Injected as text (probeSource), so engineProbe may use nothing from outside itself.

/**
 * @typedef {{context?: Record<string, unknown>, bust?: string, edits?: {name: string, find: string, put: string, only?: string}[]}} ProbeConfig
 * context: WebGL context attributes to force on the plate's canvas; bust: a literal worked into every fragment shader, so that neither
 * Chrome's nor the driver's shader cache has seen it; edits: text replaced in the fragment shaders (find: a regular expression;
 * only: just in the program with this label), each counted in __engine.edits.
 */

/** @param {ProbeConfig} cfg */
function engineProbe(cfg) {
  const now = () => performance.now();
  const P = {
    gl: null, attrs: null, gpu: '', contextAt: 0, programs: [], marks: {}, edits: {}, frames: [], vertices: {}, uploadMs: 0, uploads: 0,
    skip: new Set(), noA2C: false, coarse: null, mode: 'off', epoch: 0, samples: [],
  };
  Object.assign(window, {__engine: P});
  const labelOf = (vs, fs) => {
    const depth = fs.includes('DEPTH_PACKING'), named = /#define SHADER_NAME (\w+)/.exec(fs)?.[1] ?? '';
    if (fs.includes('int rc=T_RECIPE[mi]')) return 'lid';
    if (fs.includes('K_SIDE_DIM')) return 'box-side';
    if (fs.includes('uShadeSky')) return 'paper-shadow';
    if (vs.includes('kyotoRelief(position')) return depth ? 'depth-relief' : fs.includes('kyotoReliefPowder(vRest)') ? 'relief-powder' : (fs.includes('kyotoLay = kyotoStack(') ? 'relief-stack' : 'relief') + (fs.includes('float kyotoTrunkLit') ? '-wood' : '') + (fs.includes('kyotoBrushNormal(geometryNormal') ? '-brush' : '');
    if (vs.includes('kyotoGround(position')) return 'depth-lid';
    if (vs.includes('kyotoBox(position')) return depth ? 'depth-box' : vs.includes('vKyotoSide = uv') ? 'box-inner' : 'box' + (fs.includes('KYOTO_COAT_ON') || fs.includes('kyotoCoatPart(kyotoCoatNW') ? '-coat' : '');
    return depth ? 'depth-other' : named || 'other';
  };

  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = /** @type {typeof getContext} */ (function (type, attrs) {
    const plate = type === 'webgl2' && this.id === 'scene';
    const gl = /** @type {WebGL2RenderingContext | null} */ (getContext.call(this, type, plate ? {...attrs, ...cfg.context} : attrs));
    if (plate && gl && gl !== P.gl) { // the last one asked for: React's development mode mounts the page twice
      P.marks = {}; P.gl = gl; P.contextAt = now(); P.attrs = gl.getContextAttributes();
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      P.gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
      P.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      watch(this);
    }
    return gl;
  });
  /** When the canvas says it changed hands: webgl, three (the first live frame) or static. */
  const watch = canvas => new MutationObserver(() => {
    if (P.gl.canvas !== canvas) return;
    const r = canvas.dataset.renderer; if (r && !P.marks[`renderer:${r}`]) P.marks[`renderer:${r}`] = now();
    if (canvas.dataset.buildMs && !P.marks.built) { P.marks.built = now(); P.marks.buildMs = Number(canvas.dataset.buildMs); }
  }).observe(canvas, {attributes: true});

  const GL = WebGL2RenderingContext.prototype;
  const wrap = (name, make) => { const was = GL[name]; GL[name] = make(was); };
  // The shader's type is remembered, not asked for: getShaderParameter waits for the GPU process, and the wait would land in the first frame.
  const fragments = new WeakSet();
  wrap('createShader', was => function (type) { const shader = was.call(this, type); if (type === this.FRAGMENT_SHADER) fragments.add(shader); return shader; });
  const sources = new WeakMap(), attached = new WeakMap(), labels = new WeakMap();
  wrap('shaderSource', was => function (shader, text) {
    if (this === P.gl && fragments.has(shader)) {
      const name = labelOf('', text);
      for (const e of cfg.edits ?? []) {
        if (e.only && e.only !== name) continue;
        const hits = text.match(new RegExp(e.find, 'g'))?.length ?? 0;
        if (hits) { text = text.replace(new RegExp(e.find, 'g'), e.put); P.edits[e.name] = (P.edits[e.name] ?? 0) + hits; }
      }
      if (cfg.bust && text.includes('pc_fragColor')) { const at = text.lastIndexOf('}'); text = text.slice(0, at) + `pc_fragColor.a += ${cfg.bust};\n}`; }
    }
    sources.set(shader, text);
    return was.call(this, shader, text);
  });
  wrap('attachShader', was => function (program, shader) { attached.set(program, [...(attached.get(program) ?? []), shader]); return was.call(this, program, shader); });
  wrap('linkProgram', was => function (program) {
    const at = now(); was.call(this, program);
    if (this !== P.gl) return;
    const [a, b] = attached.get(program).map(s => sources.get(s)), [vs, fs] = a.includes('gl_Position') ? [a, b] : [b, a];
    const row = {label: labelOf(vs, fs), at, callMs: now() - at, doneMs: null, vsChars: vs.length, fsChars: fs.length, vs, fs};
    labels.set(program, row.label); P.programs.push(row);
    const ext = this.getExtension('KHR_parallel_shader_compile');
    if (!ext) return;
    const poll = () => { if (this.getProgramParameter(program, ext.COMPLETION_STATUS_KHR)) row.doneMs = now() - at; else setTimeout(poll, 8); };
    setTimeout(poll, 0);
  });
  for (const name of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texStorage2D', 'generateMipmap']) wrap(name, was => function (...args) {
    const at = now(), r = was.apply(this, args); if (this === P.gl) { P.uploadMs += now() - at; P.uploads++; } return r;
  });

  // What is being drawn: the program's label, and whether it goes to the screen or into the shadow map.
  let current = '', pass = 'screen', asked = 0, draws = 0;
  wrap('useProgram', was => function (program) { if (this === P.gl) current = labels.get(program) ?? ''; return was.call(this, program); });
  wrap('bindFramebuffer', was => function (target, fb) { if (this === P.gl && target !== this.READ_FRAMEBUFFER) pass = fb ? 'fbo' : 'screen'; return was.call(this, target, fb); });
  wrap('enable', was => function (cap) { if (this === P.gl && P.noA2C && cap === this.SAMPLE_ALPHA_TO_COVERAGE) return; return was.call(this, cap); });
  const pending = [];
  const begin = key => { const q = P.gl.createQuery(); P.gl.beginQuery(P.timer.TIME_ELAPSED_EXT, q); return {q, key, epoch: P.epoch}; };
  const end = open => { P.gl.endQuery(P.timer.TIME_ELAPSED_EXT); pending.push(open); };
  const collect = () => {
    if (!pending.length) return;
    const lost = P.gl.getParameter(P.timer.GPU_DISJOINT_EXT);
    while (pending.length && P.gl.getQueryParameter(pending[0].q, P.gl.QUERY_RESULT_AVAILABLE)) {
      const {q, key, epoch} = pending.shift();
      if (!lost) P.samples.push({key, epoch, gpu: P.gl.getQueryParameter(q, P.gl.QUERY_RESULT) / 1e6});
      P.gl.deleteQuery(q);
    }
  };
  /**
   * The lid's grid (box.js: NX by NZ cells, six vertices a cell) drawn with every kx-th and kz-th line only, by an index buffer over the same
   * vertices: the same shader and the same pixels in fewer triangles. What it saves is the shading a pixel on a triangle's edge gets twice.
   */
  const LID_CELLS = [120, 78], grids = new Map();
  const coarseLid = (gl, draw, args) => {
    const [NX, NZ] = LID_CELLS, [kx, kz] = P.coarse, key = `${kx}:${kz}`;
    if (args[2] !== NX * NZ * 6) throw new Error(`the lid is not ${NX} x ${NZ} cells any more: ${args[2]} vertices`);
    if (!grids.has(key)) {
      const at = (i, j) => (Math.min(j, NZ - 1) * NX + Math.min(i, NX - 1)) * 6 + (i === NX ? (j === NZ ? 2 : 1) : j === NZ ? 5 : 0), index = [];
      for (let j = 0; j < NZ; j += kz) for (let i = 0; i < NX; i += kx) { const a = at(i, j), b = at(i + kx, j), c = at(i + kx, j + kz), d = at(i, j + kz); index.push(a, b, c, a, c, d); }
      const buffer = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index), gl.STATIC_DRAW);
      grids.set(key, {buffer, n: index.length});
    }
    const {buffer, n} = grids.get(key);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer); draw.call(gl, gl.TRIANGLES, n, gl.UNSIGNED_INT, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
  };
  const drawElements = GL.drawElements;
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) wrap(name, was => function (...args) {
    if (this !== P.gl) return was.apply(this, args);
    asked++;
    if (P.skip.has(current) || P.skip.has(pass) || P.skip.has('all')) return;
    draws++;
    const go = P.coarse && current === 'lid' && pass === 'screen' ? () => coarseLid(this, drawElements, args) : () => was.apply(this, args);
    if (P.mode !== 'draw') return go();
    P.vertices[`${pass}:${current}`] = Math.max(P.vertices[`${pass}:${current}`] ?? 0, name.startsWith('drawElements') ? args[1] : args[2]);
    const open = begin(`${pass}:${current}`); go(); end(open);
  });

  // One row per animation frame callback that drew: its interval, its main-thread time and (mode 'frame') its GPU time.
  const raf = window.requestAnimationFrame.bind(window); let lastDrawn = 0;
  window.requestAnimationFrame = cb => raf(time => {
    if (!P.gl) return cb(time);
    collect(); asked = draws = 0;
    const open = P.mode === 'frame' ? begin('frame') : null, epoch = P.epoch, at = now();
    try { cb(time); } finally {
      const cpu = now() - at;
      if (open) { end(open); if (!asked) P.gl.deleteQuery(pending.pop().q); } // another part of the page's callback: not a frame of the plate
      if (asked) { P.frames.push({epoch, at, gap: lastDrawn ? time - lastDrawn : 0, cpu, draws}); lastDrawn = time; }
    }
  });
  const quantile = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? Math.round(100 * s[Math.min(s.length - 1, Math.floor(p * s.length))]) / 100 : null; };
  const spread = xs => ({n: xs.length, p50: quantile(xs, .5), p95: quantile(xs, .95)});
  const wait = ms => new Promise(r => setTimeout(r, ms));
  /**
   * Frames for `ms` with `skip` left out, after `settle` ms that do not count.
   * mode 'frame': interval, main-thread and GPU time a frame; 'draw': GPU time a frame by pass and program (the queries cost a little themselves).
   */
  P.measure = async ({ms = 2500, settle = 700, mode = 'frame', skip = [], noA2C = false, coarse = null} = {}) => {
    P.skip = new Set(skip); P.noA2C = noA2C; P.coarse = coarse; P.mode = P.timer ? mode : 'off';
    await wait(settle);
    const epoch = ++P.epoch; await wait(ms); P.epoch++; P.mode = 'off'; P.skip = new Set(); P.noA2C = false; P.coarse = null;
    for (let left = 100; left && pending.some(p => p.epoch === epoch); left--) await wait(50);
    const frames = P.frames.filter(f => f.epoch === epoch).slice(1), gpu = P.samples.filter(s => s.epoch === epoch), n = Math.max(1, frames.length);
    const out = {size: [P.gl.canvas.width, P.gl.canvas.height], gap: spread(frames.map(f => f.gap)), cpu: spread(frames.map(f => f.cpu)), draws: quantile(frames.map(f => f.draws), .5)};
    if (mode === 'frame') out.gpuMs = spread(gpu.map(s => s.gpu));
    else {
      const by = {}; for (const s of gpu) by[s.key] = (by[s.key] ?? 0) + s.gpu;
      out.byProgram = Object.fromEntries(Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round(100 * v / n) / 100]));
      out.vertices = P.vertices;
      const times = {}; for (const s of gpu) times[s.key] = (times[s.key] ?? 0) + 1;
      out.drawsBy = Object.fromEntries(Object.entries(times).map(([k, v]) => [k, Math.round(10 * v / n) / 10]));
    }
    P.samples = []; P.frames = [];
    return out;
  };
}

/** The probe as a script for Page.addScriptToEvaluateOnNewDocument. @param {ProbeConfig} cfg */
export const probeSource = cfg => `(${engineProbe})(${JSON.stringify(cfg)});`;

/**
 * Compiles, links and first draws one program in a WebGL2 context of its own; the literal is new each time, so every cache misses. (Under
 * half a level of 255, yet far over a float's step at 1: added to an opaque alpha a smaller one leaves only a handful of different programs.)
 * linkMs is GLSL to a linked program (on D3D: ANGLE's translation and D3DCompile), drawMs the first draw read back (what the backend
 * and the driver put off until then: all of the pipeline on Vulkan and GL).
 */
function compileOnce({vs, fs, draw}) {
  const literal = ((1 + Math.random()) * 1e-3).toExponential(12), at = fs.lastIndexOf('}');
  const text = fs.includes('pc_fragColor') ? fs.slice(0, at) + `pc_fragColor.a += ${literal};\n}` : fs;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4;
  const gl = canvas.getContext('webgl2'), t0 = performance.now();
  gl.getExtension('EXT_color_buffer_float');
  const mk = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); return s; };
  const p = gl.createProgram(), f = mk(gl.FRAGMENT_SHADER, text); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, f); gl.linkProgram(p);
  const ok = gl.getProgramParameter(p, gl.LINK_STATUS), linkMs = Math.round(performance.now() - t0);
  const log = ok ? '' : `${gl.getProgramInfoLog(p)}\n${gl.getShaderInfoLog(f)}`.slice(0, 600);
  let drawMs = null, error = 0, hlsl = null;
  if (ok && draw) {
    /** @type {number[]} */
    const samplers = [gl.SAMPLER_2D, gl.SAMPLER_CUBE, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_3D, gl.SAMPLER_2D_ARRAY], t1 = performance.now(); gl.useProgram(p);
    for (let i = 0, unit = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const u = gl.getActiveUniform(p, i);
      if (samplers.includes(u.type)) gl.uniform1iv(gl.getUniformLocation(p, u.name), Array.from({length: u.size}, () => unit++));
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    drawMs = Math.round(performance.now() - t1); error = gl.getError();
  }
  if (draw === 'hlsl') hlsl = gl.getExtension('WEBGL_debug_shaders')?.getTranslatedShaderSource(f) ?? null;
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return {ok, linkMs, drawMs, error, log, hlsl};
}
/** @param {{vs: string, fs: string, draw?: boolean | 'hlsl'}} program */
export const compileSource = program => `(${compileOnce})(${JSON.stringify(program)})`;
