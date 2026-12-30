// The bunko's sounds: which SFX Kit sound meets which moment, in one table (docs/adr/0034; files and provenance: sfx/README.md), and the garden heard
// under them (ambience.js, docs/adr/0067).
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
 * The page's one way to be heard, made at the first press and kept: a box mounted again after a volume may be heard at once, where a new context would wait
 * for another press.
 * @type {AudioContext|null}
 */
let context = null;
/**
 * The box in view, whose sounds may come at any moment (a drag held for long arms without a new press), and the wait before the device is let go: the page's too,
 * so a box that leaves cannot silence the next.
 * @type {object|null}
 */
let near = null;
let /** @type {ReturnType<typeof setTimeout>|number} */ resting = 0;
/** The garden comes up and goes over this long, s; and once no box is in view, the audio device is let go after this many ms (past the longest cue). */
const GARDEN_FADE = {in: 3, out: .6}, REST_MS = 2500;
/** Lets the audio device go once no box is in view. */
function rest() {
  clearTimeout(resting);
  if (!near) resting = setTimeout(() => context?.suspend().catch(() => {}), REST_MS);
}

/**
 * The cues are always on (the user, 2026-12-17: they only answer the hand); the garden has a switch. study.js mutes both with reduced motion. The files are
 * decoded at once (an OfflineAudioContext needs no gesture), so even the first cue has them; the garden's own code comes when it is first to be heard.
 * A browser without Web Audio, or one that cannot decode a file, simply stays silent.
 */
export function createSound() {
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

  /** What the window shows, while the garden is to be heard. @type {import('./ambience.js').Scene|null} */
  let scene = null;
  /** The garden once it is made. @type {{level: GainNode, ambience: Awaited<ReturnType<typeof import('./ambience.js').createAmbience>>}|null} */
  let garden = null;
  let coming = false, destroyed = false, /** @type {ReturnType<typeof setInterval>|number} */ steps = 0, stepMs = 0;
  const self = {};
  function fade(to, sec) {
    if (!context || !garden) return;
    const {gain} = garden.level, now = context.currentTime, from = gain.value; // read first: some browsers fall back to an older value once it is cancelled
    gain.cancelScheduledValues(now); gain.setValueAtTime(from, now); gain.linearRampToValueAtTime(to, now + sec);
  }
  async function plant() {
    coming = true;
    try {
      const {createAmbience, AMBIENCE_SPEC} = await import('./ambience.js'), level = context.createGain();
      level.gain.value = 0; level.connect(context.destination);
      const ambience = await createAmbience(context, level, {rest: () => new Promise(resolve => setTimeout(resolve))});
      if (destroyed) { ambience.end(); level.disconnect(); return; }
      garden = {level, ambience}; stepMs = AMBIENCE_SPEC.stepMs;
      follow();
    } catch (error) { console.warn('The garden stays silent:', error); }
  }
  /** Brings what is heard in line with `scene`. */
  function follow() {
    if (!scene) {
      if (steps) { clearInterval(steps); steps = 0; fade(0, GARDEN_FADE.out); }
      return;
    }
    if (context?.state !== 'running') return; // asked again when it runs
    if (!garden) { if (!coming) void plant(); return; }
    const {ambience} = garden;
    if (!steps) { fade(1, GARDEN_FADE.in); steps = setInterval(() => { if (scene) ambience.step(scene); }, stepMs); }
    ambience.step(scene);
  }
  function prepare() {
    if (!supported) return;
    context ??= new AudioContext();
    context.onstatechange = follow;
    // A touch grants the browser's permission on pointerup, not pointerdown; iOS also reports 'interrupted'.
    if (context.state !== 'running') context.resume().catch(() => {});
    rest(); follow();
  }
  return {
    /** Call on every press (pointerdown, pointerup, keydown): makes the context once, and resumes it. */
    prepare,
    /**
     * Whether the box is in view, and what is to be heard of the garden then: what the window shows, or null for silence.
     * @param {boolean} inView @param {import('./ambience.js').Scene|null} next
     */
    heed(inView, next) {
      scene = next;
      if (inView) near = self; else if (near === self) near = null;
      // A page that has been pressed may go on being heard without another press.
      if (scene && (context || navigator.userActivation?.isActive)) prepare(); else { rest(); follow(); }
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
    /** The box goes; the context stays for the next one. */
    destroy() {
      const going = garden;
      this.heed(false, null);
      destroyed = true;
      if (going) setTimeout(() => { going.ambience.end(); going.level.disconnect(); }, GARDEN_FADE.out * 1000 + 100);
    },
  };
}
