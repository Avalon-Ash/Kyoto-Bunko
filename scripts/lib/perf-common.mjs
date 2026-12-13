// Shared by the perf scripts (perf-home.mjs, perf-volume.mjs): argument parsing, the long-frame bound, the GPU string.

/** `--name value` from the command line, or the fallback. */
export const cliArg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };

/** A task or frame longer than this is "long" (the Long Tasks API's bound; also the 20 Hz line a user feels as a stall). */
export const LONG_FRAME_MS = 50;

/** Page expression: the WebGL renderer string, so every number is tied to the GPU that produced it (on this machine
 * headless Chrome may pick the integrated GPU, ~20x slower, unless asked for the discrete one). */
export const GPU_RENDERER_EXPR = `(() => { const g = document.createElement('canvas').getContext('webgl2'), x = g?.getExtension('WEBGL_debug_renderer_info');
  return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; })()`;
