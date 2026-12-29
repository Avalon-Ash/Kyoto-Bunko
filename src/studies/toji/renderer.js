// The cabinet's picture: the three.js makie plate where the device can run it, a still picture of the plate where it cannot.
// It knows nothing of gestures or pages; study.js hands it a frame description and gets the camera matrix back for hit-testing.
//
// Which one draws:
//   three.js   the default. WebGL2 is taken from the canvas and plate/three-renderer.js is loaded on demand.
//   static     plate/static-plate.js: no WebGL2, three.js failed to load or start, a shader failed, or the context was lost.
//              ?plate=static forces it (for checking the fallback by hand); the canvas never asks for a GL context then.
// Until three.js can draw (module loading, first plate building, or shaders compiling) the canvas shows the still
// picture as a placeholder. data-renderer stays 'webgl' until the first live frame, or becomes 'static' on fallback.
import {multiply, lookAt, ortho} from './geometry.js';
import {viewBox, renderDpr} from './view.js';
import {createStaticPlate} from './plate/static-plate.js';
import {currentSeason, loadSeason, setSeason} from './plate/season.js';
import {adjacentCabinet} from './collection';
import {EYE, TARGET, NEAR, FAR} from './plate/camera.js';
import {cancelBuild, finishBuildInTasks} from './plate/ward-build.js';

// Fixed home camera.
const CAMERA_VIEW = lookAt(EYE, TARGET);
/** zoom/cx/cy default to the full frame; view.js keeps zoom 1 identical to the original framing. */
export function cameraMatrix(width, height, zoom = 1, cx = 0, cy = 0) {
  const v = viewBox(width / height, zoom, cx, cy);
  return multiply(ortho(v.left, v.right, v.bottom, v.top, NEAR, FAR), CAMERA_VIEW);
}

/**
 * @typedef {{time:number, moving:boolean, still:boolean, flat:boolean, night:boolean, ground:number, lift:number, opening:number, rolls?:'all'|'taken'|'alone',
 * px:number, py:number, zoom:number, panX:number, panY:number, presence?:number, burn?:number, paper?: {fibre: HTMLImageElement, mark: HTMLCanvasElement|null, tile: [number, number]|null, color: string, read: {left:number, top:number, right:number, bottom:number}[]}|null, room?: import('./plate/room-hand-layer.js').NightRoom|null, offset?:number, kick?:number, years?:number|null, trails:{x:number, z:number, time:number}[]}} Frame
 * px, py: the hand, counted from the middle of the box (view.js handOnScreen); 0, 0 at rest.
 * @param {HTMLCanvasElement} canvas
 * @param {string} wardId
 * @param {() => void} [onReady] called when the renderer's loading state changes or a cabinet picture is ready
 * @param {{static?: boolean, night?: boolean}} [options] static: use the still picture without trying WebGL (also what ?plate=static does);
 * night: the light of the first frame, which the still picture uses to fetch the right file first
 */
export function createRenderer(canvas, wardId, onReady, options = {}) {
  const forced = options.static || (typeof location !== 'undefined' && new URLSearchParams(location.search).get('plate') === 'static');
  let gl2 = null;
  if (!forced) { try { gl2 = canvas.getContext('webgl2', {alpha: true, antialias: true, stencil: true, powerPreference: 'low-power'}); } catch { gl2 = null; } }
  let ward = wardId, night = Boolean(options.night), draws = 0, loading = false, disposed = false, plate = null;
  const ready = () => { if (!disposed) onReady?.(); };
  /** three.js starting in steps (a ward-build.js slot), until it can take the plate; null otherwise. @type {import('./plate/ward-build.js').WardBuild<ReturnType<typeof import('./plate/three-renderer.js').createThreeRenderer>> | null} */
  let setup = null;
  /** The one place that says the renderer is still getting its first picture ready. */
  const pending = () => loading || Boolean(plate?.loading?.());
  /** The still picture laid under the canvas while three.js cannot draw yet; gone at the first frame three.js draws. */
  let placeholder = null;
  const dropPlaceholder = () => { placeholder?.dispose(); placeholder = null; };
  const clear = (w, h) => { gl2.bindFramebuffer(gl2.FRAMEBUFFER, null); gl2.viewport(0, 0, w, h); gl2.clearColor(0, 0, 0, 0); gl2.clear(gl2.COLOR_BUFFER_BIT | gl2.DEPTH_BUFFER_BIT); };
  /** The still picture: the canvas keeps its (empty) buffer and carries the picture as its CSS background. */
  const useStatic = () => {
    loading = false;
    if (setup) { cancelBuild(setup); setup = null; } // a three.js still starting is not needed any more (its finally frees it)
    dropPlaceholder();
    plate?.dispose();
    // A failed frame may have left pixels over the CSS background or left GL state from a render pass. This is the path taken when
    // three.js could not start, so the context may be unusable: the picture is shown whether or not the canvas could be cleared.
    try {
      if (gl2 && !gl2.isContextLost()) {
        gl2.disable(gl2.SCISSOR_TEST); gl2.colorMask(true, true, true, true); gl2.depthMask(true);
        clear(canvas.width, canvas.height);
      }
    } catch { /* nothing to clear */ }
    plate = createStaticPlate(canvas, ready, night);
    canvas.dataset.renderer = 'static';
    setMesh(ward);
  };
  /** The season of the last picture put up, to go back to when another one does not come. */
  let shownSeason = currentSeason();
  let prepares = 0;
  /** What is drawing: the plate, or until three.js can draw the still picture standing in for it. */
  const drawing = () => plate?.kind !== 'static' && pending() ? placeholder : plate;
  /** The step a failed ward build reports, in tasks or in the call (ADR 0027). */
  const BUILD_WARD_STEP = 'build ward';
  const setMesh = id => {
    ward = id; shownSeason = currentSeason();
    if (loading) { canvas.dataset.plate = 'false'; return; }
    const source = plate;
    const isCurrent = () => !disposed && plate === source && ward === id;
    const apply = ok => {
      canvas.dataset.plate = String(ok);
      if (ok) source.prefetch?.([adjacentCabinet(id, -1).id, adjacentCabinet(id, 1).id]);
    };
    const wasPending = pending();
    let result;
    // After the first compile a switch builds the ward in this call; a throw there shows the still picture, as a failed
    // build in tasks does below. The still picture itself has nothing to fall back to.
    try { result = source?.setWard(id) ?? false; } catch (error) {
      if (source?.kind === 'static') throw error;
      fallback(error, BUILD_WARD_STEP);
      return;
    }
    if (typeof result === 'boolean') {
      apply(result);
      if (wasPending && !pending()) ready();
      return;
    }
    // The ward has a plate that is still being built: 'true' as before, so the still picture standing in for it (which has
    // its own shadow) gets no second one from bunko.css. A cancelled build leaves it to the setMesh that cancelled it.
    canvas.dataset.plate = 'true';
    void result.then(ok => {
      if (ok !== undefined && isCurrent()) apply(ok);
    }).catch(error => {
      if (isCurrent()) fallback(error, BUILD_WARD_STEP);
    });
  };
  /**
   * Every failure shows the still picture; the log says at which step it came (load, start, first ward, build ward, or later: a shader that failed to compile or link, a frame that threw).
   * @param {unknown} error
   * @param {string} step
   */
  const fallback = (error, step) => {
    if (disposed || plate?.kind === 'static') return;
    console.warn(`three.js plate unavailable (${step}), showing the still picture:`, error);
    useStatic(); ready();
  };
  if (!gl2) {
    useStatic();
  } else {
    loading = true;
    let step = 'load';
    // Loaded on demand: three.js is large and the home page may never need it. It starts in steps (still loading meanwhile, so
    // the still picture stands in), yielding between them like every ward build (ADR 0027).
    Promise.all([import('./plate/three-renderer.js'), loadSeason()]).then(async ([{createThreeRendererInSteps}]) => {
      if (disposed) return;
      step = 'start';
      setup = {gen: createThreeRendererInSteps(gl2, canvas, ready, error => fallback(error, step)), entry: null, buildMs: 0};
      const started = setup;
      await finishBuildInTasks(started);
      if (setup === started) setup = null;
      const three = started.entry;
      if (!three) return; // closed by dispose()
      if (disposed || plate) { three.dispose(); return; } // disposed, or already showing the still picture
      loading = false;
      plate = three;
      step = 'first ward';
      setMesh(ward); ready();
      step = 'compile or draw';
    }).catch(error => fallback(error, step));
  }
  /** The canvas's drawing size for frame f (resized if needed), its camera matrix and the plate units one pixel covers. */
  const size = f => {
    const dpr = renderDpr(devicePixelRatio, f.zoom, canvas.clientWidth, canvas.clientHeight), w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return {w, h, projection: cameraMatrix(w, h, f.zoom, f.panX, f.panY), unitsPerPx: viewBox(w / h, f.zoom).halfW * 2 / w};
  };
  return {
    setMesh,
    /**
     * Gets a cabinet ready in `season` while the picture on show stays, and resolves true once setMesh can put it up at once
     * (docs/adr/0041). `id`: the cabinet; without one, whichever is on show by then. False: a later prepare took over. Rejects when
     * something did not come; the season on show is then the one in hand again.
     * @param {import('../../data/events/seasons').Season | null} season
     * @param {string} [id]
     */
    async prepare(season, id) {
      const turn = ++prepares, mine = () => !disposed && turn === prepares;
      try {
        await loadSeason(season);
        if (!mine()) return false;
        if (season !== currentSeason()) {
          setSeason(season);
          if (plate && plate.kind !== 'static') {
            plate.newSeason();
            if (pending()) setMesh(ward); // the first plate starts over, in this season
          }
        }
        for (;;) {
          const source = drawing(), wanted = id ?? ward;
          if (source && source === placeholder) await placeholder.prepare(wanted).then(() => placeholder?.setWard(wanted), () => {}); // no picture to stand in: the plate comes all the same
          else await source?.prepare(wanted);
          if (!mine()) return false;
          if (source === drawing() && wanted === (id ?? ward)) return true; // else three.js got ready, or the cabinet changed: once more
        }
      } catch (error) {
        if (!mine()) return false;
        if (currentSeason() !== shownSeason) {
          setSeason(shownSeason);
          if (plate && plate.kind !== 'static') plate.newSeason();
          setMesh(ward);
        }
        throw error;
      }
    },
    /** True while the first live frame is in preparation, or the still picture has not arrived. */
    loading: pending,
    /** Which of its own parts have come: 'engine', what draws or the still picture in its place; 'box', as it will stay. */
    arrived: () => /** @type {('engine'|'box')[]} */ (!plate ? [] : pending() || plate.settled?.() === false ? ['engine'] : ['engine', 'box']),
    /** 'webgl' (preparing the first live frame), 'three' or 'static'. */
    mode: () => plate?.kind ?? (pending() ? 'webgl' : 'three'),
    /** True while the renderer itself is fading a layer in and needs another frame. */
    animating: () => Boolean(plate?.animating?.()),
    /** A tap on a part of a plate in close-up; '' when there is no plate or nothing was met. */
    poke: (x, z, time) => plate?.poke(x, z, time) ?? '',
    /** The still picture of `id` on a neighbour's canvas. False when this renderer is not the still picture (the caller draws it itself). */
    paintNeighbour(target, id, night) {
      if (plate?.kind !== 'static') return false;
      // Clear any three.js snapshot above the CSS background.
      target.getContext('2d')?.clearRect(0, 0, target.width, target.height);
      plate.paint(target, id, night);
      return true;
    },
    /**
     * Draws the neighbouring cabinet `id` at rest into this canvas (the caller copies it out and draws its own cabinet again).
     * False when three.js cannot draw it yet: not drawing, or the neighbour not yet built and compiled by the prefetch.
     */
    drawNeighbour(id, f) {
      if (plate?.kind === 'static' || !plate?.drawNeighbour || pending()) return false;
      const {projection, unitsPerPx} = size(f);
      return plate.drawNeighbour(id, f, projection, unitsPerPx);
    },
    /** Draws one frame and returns the camera matrix it used. @param {Frame} f */
    draw(f) {
      night = f.night;
      canvas.dataset.renderedWard = ward; canvas.dataset.frames = String(++draws);
      if (plate?.kind === 'static') {
        const projection = cameraMatrix(Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight), f.zoom, f.panX, f.panY);
        plate.draw(f);
        return projection;
      }
      const {w, h, projection, unitsPerPx} = size(f);
      if (pending()) {
        clear(w, h);
        placeholder ??= createStaticPlate(canvas, ready, f.night);
        placeholder.paint(canvas, ward, f.night, f.zoom, f.panX, f.panY);
        return projection;
      }
      dropPlaceholder();
      if (!plate) { clear(w, h); return projection; }
      plate.draw(f, projection, unitsPerPx);
      return projection;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (setup) { cancelBuild(setup); setup = null; }
      plate?.dispose();
      dropPlaceholder();
    },
  };
}
