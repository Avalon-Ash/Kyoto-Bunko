// The bunko's sounds (docs/adr/0034): which SFX Kit sound meets which moment, in one table. Files and provenance: sfx/README.md.
import {OPEN_DURATION} from './interaction.js';

/**
 * id: the kit sound (file sfx/<id>.ogg). sync: its sync.at in sounds.json (s), the part of the file that meets the moment.
 * meetMs: when the moment comes after the cue is played; the sound starts at meetMs - sync (sfx-kit "Place").
 */
export const CUES = Object.freeze({
  // The lid eases with smoothstep (uOpening in plate/three-renderer.js), so it moves fastest halfway through the opening.
  open: Object.freeze({id: 'whoosh-slow-soft', sync: .452, meetMs: OPEN_DURATION / 2}),
  close: Object.freeze({id: 'impact-light-firm', sync: .011, meetMs: 0}),
  armed: Object.freeze({id: 'data-tick', sync: .008, meetMs: 0}),
});

/** Seconds from the call to the sound's start; a sync point later than the moment starts it at once (all under 0.05 s). */
export const cueDelay = cue => Math.max(0, cue.meetMs / 1000 - cue.sync);

/**
 * Always on (the user, 2026-12-17: the sounds only answer the hand, nothing plays on its own); study.js mutes them with
 * reduced motion. The files are decoded at once (an OfflineAudioContext needs no gesture), so even the first cue has
 * them; the playing context is made on the first press, inside the user's gesture.
 * A browser without Web Audio, or one that cannot decode a file, simply stays silent.
 */
export function createSound() {
  /** @type {AudioContext|null} */
  let context = null;
  /** @type {Map<string, AudioBuffer>} */
  const buffers = new Map();
  /** @type {AudioBufferSourceNode|null} */
  let last = null;
  const supported = typeof fetch === 'function' && typeof AudioContext === 'function' && typeof OfflineAudioContext === 'function';
  if (supported) {
    // The kit's rate; a buffer source resamples to whatever rate the playing context runs at.
    const decoder = new OfflineAudioContext(1, 1, 48000);
    for (const id of new Set(Object.values(CUES).map(cue => cue.id))) {
      fetch(new URL(`./sfx/${id}.ogg`, import.meta.url)).then(response => response.arrayBuffer())
        .then(data => decoder.decodeAudioData(data)).then(buffer => buffers.set(id, buffer)).catch(() => {});
    }
  }
  return {
    /** Call on every press (pointerdown, pointerup, keydown): makes the context once, and resumes it. */
    prepare() {
      if (!supported) return;
      context ??= new AudioContext();
      // A touch grants the browser's permission on pointerup, not pointerdown; iOS also reports 'interrupted'.
      if (context.state !== 'running') context.resume().catch(() => {});
    },
    /** @param {keyof typeof CUES} name */
    play(name) {
      const cue = CUES[name], buffer = buffers.get(cue.id);
      if (!context || !buffer) return;
      if (context.state === 'suspended') {
        // Outside a gesture (a touch drag's first move) resume is refused and a queued sound would play at the next tap.
        if (navigator.userActivation && !navigator.userActivation.isActive) return;
        context.resume().catch(() => {});
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start(context.currentTime + cueDelay(cue));
      last = source;
    },
    /** Silences the last cue: its moment is not coming after all. */
    stop() { last?.stop(); last = null; },
    destroy() {context?.close().catch(() => {});context = null;},
  };
}
