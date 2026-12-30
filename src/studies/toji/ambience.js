// The garden as it is heard from the desk (docs/adr/0067): the wind in what the window shows, and who calls there at this season and hour. All of it is
// made here from noise and tones; there is no recording, so nothing is ever heard to start over.
//
// No DOM and no clock of its own: `step` is called with what the window shows and draws its chances from `random`, so the same lines play on the page, are
// written to a file by scripts/ambience-render.mjs and are tried out on the listening page.
import {SKY_SLOTS} from './plate/room-sky.js';

/** @typedef {import('../../data/events/seasons').Season} Season */
/** @typedef {import('./plate/room-sky.js').SkySlot} SkySlot */
/** @typedef {{season: Season, slot: SkySlot}} Scene what the window shows */
/** @typedef {keyof typeof VOICES} Voice */

const DAY = /** @type {readonly SkySlot[]} */ (SKY_SLOTS.day), NIGHT = /** @type {readonly SkySlot[]} */ (SKY_SLOTS.night);

/**
 * What is heard, by season: the leaves the wind is in (null: no wind), and who is heard in which slots of the sky. The pictures are of one day a season (early April, late July, late
 * November, midwinter); who calls is what calls in Honshu in that season at that hour, with the sources in docs/GARDEN_SOUNDS.md. Written here and nowhere else.
 * @type {Readonly<Record<Season, {leaves: keyof typeof LEAVES | null, heard: Partial<Record<Voice, readonly SkySlot[]>>}>>}
 */
export const GARDEN = Object.freeze({
  spring: {leaves: 'young', heard: {uguisu: DAY}},
  summer: {leaves: 'full', heard: {aburazemi: ['morning', 'noon', 'afternoon'], higurashi: ['dawn', 'dusk'], suzumushi: NIGHT, aobazuku: NIGHT}},
  autumn: {leaves: 'dry', heard: {enma: NIGHT, kanetataki: ['dusk', ...NIGHT]}},
  winter: {leaves: 'bare', heard: {thaw: ['noon', 'afternoon'], slide: [...DAY, ...NIGHT]}},
});

/**
 * The leaves by season. wood: the share of the wind heard in the wood behind the fence, woodHz: its middle; maple: the share in the branch before the window,
 * hz: its middle, speed: how fast its grains run (a dry leaf is short and hard, a young one soft). Snow takes the upper half of everything (bare).
 */
const LEAVES = Object.freeze({
  young: {wood: .8, woodHz: 700, maple: .45, hz: 2300, speed: .8},
  full: {wood: 1, woodHz: 760, maple: 1, hz: 2900, speed: 1},
  dry: {wood: .75, woodHz: 820, maple: .9, hz: 4300, speed: 1.4},
  bare: {wood: 1, woodHz: 480, maple: 0, hz: 2000, speed: 1},
});

export const AMBIENCE_SPEC = Object.freeze({
  /** How often `step` is to be called, and how far ahead it lays what is heard: a slow frame leaves no hole. */
  stepMs: 100, aheadSec: .4,
  /** One light or season gives way to the next over this long. */
  turnSec: 1.5,
  noiseSec: 11, rustleSec: 7,
  /** Gusts: each is `strength` of the wind over `sec`, so no wave repeats. It crosses the garden: the maple has it `cross` s after the wood behind. night: the air is calmer. floorHz: under it there is only rumble, which a phone cannot give and a loudspeaker makes too much of. */
  wind: Object.freeze({gain: .068, floorHz: 200, sec: [3, 8], strength: [.25, 1], cross: .9, night: .72}),
  /** Leaves stir only in a wind stronger than `stir`; over it they grow louder faster than the wind does. */
  maple: Object.freeze({gain: 1.3, stir: .3, pan: .35}),
  /** The first caller is heard this soon after the garden is, s; a visitor who opens the lid at once still hears that somebody is there. */
  firstSec: [1.5, 5],
  /** How the wood behind the fence answers a call. */
  wood: Object.freeze({sec: 1.3, gain: .5}),
});

/** @param {readonly number[]} range */
const mix = ([from, to], t) => from + (to - from) * t;

/**
 * Who is heard. rest: s between the end of one and the next; db: over the bus. far: the share of it that comes by way of the wood. lay(kit, at): lays one, from `at` on,
 * and returns when it ends. Pitches and rhythms with a source are in docs/GARDEN_SOUNDS.md; the rest is set by eye on the spectrogram.
 */
export const VOICES = Object.freeze({
  /** 鶯, ホーホケキョ: a level whistle that swells, then three quick syllables. Each song at one of its own pitches. */
  uguisu: {rest: [9, 22], db: -33, far: .55, lay({tone, pick, between}, at) {
    const f = pick([1450, 1700, 1950]), hold = between([.85, 1.15]);
    tone(at, hold, [f * .985, f, f, f], [0, .12, .35, .75, 1, .9, 0]);
    let t = at + hold + .05;
    for (const [sec, pitch, loud] of /** @type {const} */ ([[.075, [2100, 2700], .8], [.1, [2900, 4500, 3700], 1], [.19, [4300, 3100, 2350, 2250], .95]])) {
      tone(t, sec, pitch, [0, loud, loud, 0]);
      t += sec + .018;
    }
    return t;
  }},
  /** 油蟬, ジリジリジリ…: a sizzle, as of oil in a pan, that rises, stands and lets go; from the trees behind. */
  aburazemi: {rest: [4, 13], db: -23, far: .8, lay({sizzle, between}, at) {
    const sec = between([11, 17]);
    sizzle(at, sec, 5700 * between([.96, 1.04]), 2.2, between([12, 15]), [0, .25, .7, .95, 1, .95, 1, .9, .5, 0]);
    return at + sec;
  }},
  /** 蜩, カナカナカナ…: a run of ringing syllables that slows, sinks and dies away; from the trees behind, mostly two in turn. */
  higurashi: {rest: [3, 11], db: -28, far: .8, lay({rasp, between, random}, at) {
    const one = (from, f, loud) => {
      const sec = between([4.5, 7]), beats = [];
      for (let t = 0; t < sec;) { const k = t / sec; beats.push([t, loud * Math.min(1, .3 + 3 * k) * (1 - k) ** .7, 1 - .035 * k * k]); t += 1 / mix([6.4, 4.1], k); }
      rasp(from, sec + .3, f, 270, beats, .055);
      return from + sec;
    };
    const f = between([3950, 4250]), end = one(at, f, 1);
    return random() < .6 ? Math.max(end, one(at + between([1.6, 3.4]), f * 1.045, .55)) : end;
  }},
  /** 鈴虫, リーン・リーン: a trill that swells and falls, some of them on end. */
  suzumushi: {rest: [2.5, 8], db: -35, far: .2, lay({trill, between}, at) {
    const f = between([4250, 4500]);
    let t = at;
    for (let left = Math.round(between([3, 7])); left; left--) { const sec = between([.75, 1.05]); trill(t, sec, f, 44, [0, .55, 1, .85, 0]); t += sec + between([.12, .25]); }
    return t;
  }},
  /** 青葉木菟, ホッホウ・ホッホウ: two hollow notes at a time, slowly, far in the wood. */
  aobazuku: {rest: [25, 60], db: -27, far: .9, lay({tone, between}, at) {
    const f = between([800, 880]);
    let t = at;
    for (let left = Math.round(between([5, 10])); left; left--) {
      tone(t, .17, [f * .97, f, f * .98], [0, .8, .8, 0]);
      tone(t + .4, .24, [f * .98, f, f * .94], [0, 1, .85, 0]);
      t += between([1.12, 1.25]);
    }
    return t;
  }},
  /** 閻魔蟋蟀, コロコロコロリー: a long chirp of up to twelve pulses, some short ones after it. */
  enma: {rest: [1.2, 5], db: -29, far: .25, lay({tone, between}, at) {
    const f = between([3700, 3830]), chirp = (t, pulses, loud) => {
      for (let i = 0; i < pulses; i++) tone(t + i * .058, .035, [f, f * .99], [0, 1, .8, 0].map(v => v * loud * mix([.35, 1], (i + 1) / pulses)));
      return t + pulses * .058;
    };
    let t = chirp(at, Math.round(between([8, 12])), 1) + .09;
    for (let left = Math.round(between([2, 5])); left; left--) t = chirp(t, 3, .7) + .11;
    return t;
  }},
  /** 鉦叩, チン・チン・チン: single small strokes from the clipped bush, evenly. The last to be heard in the year. */
  kanetataki: {rest: [6, 16], db: -33, far: .1, lay({tone, between}, at) {
    const f = between([6500, 6900]), every = between([.52, .66]);
    let t = at;
    for (let left = Math.round(between([7, 15])); left; left--) { tone(t, .075, [f, f * .995], [0, 1, .5, .2, 0]); t += every * between([.98, 1.02]); }
    return t;
  }},
  /** Snow melting off the eaves in the sun: each edge drips at its own pace; into the basin's water it rings, on the stone it only ticks. */
  thaw: {rest: [0, 0], db: -27, far: .1, lay({tone, grain, between, random}, at) {
    const sec = 20;
    for (const [every, pan] of [[between([1.5, 2.1]), .1], [between([2.6, 3.6]), .45], [between([4, 5.6]), .7]]) {
      for (let t = at + every * random(); t < at + sec; t += every * between([.94, 1.06])) {
        const loud = between([.35, 1]);
        grain(t, .012, between([1800, 3200]), 1.2, loud * .5, pan);
        // The bubble a drop leaves behind it rings, and climbs a little as it closes.
        if (pan > .3 && random() < .7) { const f = between([850, 1700]); tone(t + .012, .11, [f, f * 1.06, f * 1.18], [0, 1, .35, .1, 0].map(v => v * loud), pan); }
      }
    }
    return at + sec;
  }},
  /** Snow sliding off a branch or the fence: a breath, and a soft landing. */
  slide: {rest: [35, 100], db: -25, far: .35, lay({grain, between}, at) {
    const pan = between([-.1, .7]), sec = between([.35, .6]);
    grain(at, sec, 900, .5, .35, pan, .6);
    grain(at + sec * .8, .28, 240, .6, 1, pan, .08);
    grain(at + sec * .8 + .05, .45, 520, .5, .4, pan, .1);
    return at + sec + .6;
  }},
});

/** Pink noise that has no seam where it starts over: its tail is folded over its head. @param {BaseAudioContext} ctx @param {() => number} random @param {() => unknown} rest */
async function pinkNoise(ctx, random, rest) {
  const rate = ctx.sampleRate, length = Math.floor(rate * AMBIENCE_SPEC.noiseSec), fold = Math.floor(rate / 2), raw = new Float32Array(length + fold);
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < raw.length; i++) {
    const white = random() * 2 - 1;
    // Paul Kellet's three poles: 3 dB less an octave.
    a = .997 * a + .029591 * white; b = .985 * b + .032534 * white; c = .95 * c + .048056 * white;
    raw[i] = (a + b + c + .1848 * white) * .6;
    if (i % SLICE === SLICE - 1) await rest();
  }
  for (let i = 0; i < fold; i++) raw[i] = raw[i] * Math.sqrt(i / fold) + raw[length + i] * Math.sqrt(1 - i / fold);
  const buffer = ctx.createBuffer(1, length, rate);
  buffer.getChannelData(0).set(raw.subarray(0, length));
  return buffer;
}
/** Samples of noise made before the page gets its turn: about 2 ms on a desktop. */
const SLICE = 1 << 16;

/** Leaves against leaves: many small dry strokes laid round a ring, so it has no seam either. They come in flurries, which is what tells leaves from a hiss. */
async function rustle(ctx, random, rest) {
  const rate = ctx.sampleRate, length = Math.floor(rate * AMBIENCE_SPEC.rustleSec), buffer = ctx.createBuffer(1, length, rate), out = buffer.getChannelData(0);
  const perSec = 420, flurries = Math.round(AMBIENCE_SPEC.rustleSec * 5), busy = Array.from({length: flurries}, () => .15 + random() ** 2);
  for (let n = 0, all = perSec * AMBIENCE_SPEC.rustleSec; n < all; n++) {
    const from = Math.floor(random() * length), at = from / length * flurries, i = Math.floor(at), here = busy[i] + (busy[(i + 1) % flurries] - busy[i]) * (at - i);
    if (random() > here) continue;
    const long = Math.floor(rate * mix([.0015, .011], random() ** 2)), loud = .1 + .9 * random() ** 4;
    for (let k = 0; k < long; k++) out[(from + k) % length] += (random() * 2 - 1) * loud * (1 - k / long) ** 2;
    if (n % 500 === 499) await rest();
  }
  return buffer;
}

/** How a wood gives a sound back: noise that dies away, a little later on one side, its upper half first. */
function answer(ctx, random) {
  const rate = ctx.sampleRate, length = Math.floor(rate * AMBIENCE_SPEC.wood.sec), buffer = ctx.createBuffer(2, length, rate);
  for (let channel = 0; channel < 2; channel++) {
    const out = buffer.getChannelData(channel), gap = Math.floor(rate * (.018 + .011 * channel));
    let low = 0;
    for (let i = gap; i < length; i++) { const k = (i - gap) / (length - gap); low += (random() * 2 - 1 - low) * mix([.7, .15], k); out[i] = low * (1 - k) ** 4; }
  }
  return buffer;
}

/**
 * The garden played into `out`. Resolves when its noise is made; `rest` is waited for between slices of that, so the page stays with the hand.
 * @param {BaseAudioContext} ctx @param {AudioNode} out
 * @param {{random?: () => number, rest?: () => unknown, garden?: typeof GARDEN}} [parts]
 */
export async function createAmbience(ctx, out, {random = Math.random, rest = () => {}, garden = GARDEN} = {}) {
  const {wind, maple, wood, turnSec, aheadSec, firstSec} = AMBIENCE_SPEC;
  const between = (/** @type {readonly number[]} */ range) => mix(range, random());
  const pink = await pinkNoise(ctx, random, rest), leaves = await rustle(ctx, random, rest), echo = answer(ctx, random);

  const gain = (value, to) => { const node = ctx.createGain(); node.gain.value = value; node.connect(to); return node; };
  const filter = (type, hz, to, q = .7) => { const node = ctx.createBiquadFilter(); node.type = type; node.frequency.value = hz; node.Q.value = q; node.connect(to); return node; };
  const panned = (pan, to) => { const node = ctx.createStereoPanner(); node.pan.value = pan; node.connect(to); return node; };
  /** @type {AudioBufferSourceNode[]} */ const beds = [];
  const bed = (buffer, from, to) => { const source = ctx.createBufferSource(); source.buffer = buffer; source.loop = true; source.connect(to); source.start(0, from); beds.push(source); return source; };

  // The wood is wide: each ear hears another part of the noise. The maple stands to the right of the window's middle.
  const woodLevel = gain(0, filter('highpass', wind.floorHz, out)), woodGust = gain(wind.strength[0], woodLevel), woodBand = [-.7, .7].map((pan, i) => { const band = filter('bandpass', 520, panned(pan, woodGust), .45); bed(pink, i * AMBIENCE_SPEC.noiseSec / 2, band); return band; });
  const mapleLevel = gain(0, out), mapleGust = gain(0, mapleLevel), mapleBand = [], grains = [-.3, .3].map((side, i) => {
    const band = filter('bandpass', 2900, panned(maple.pan + side, mapleGust), .5);
    mapleBand.push(band);
    return bed(leaves, i * AMBIENCE_SPEC.rustleSec / 2, band);
  });
  const room = ctx.createConvolver(); room.buffer = echo; room.connect(gain(wood.gain, out));

  /** One voice's way out, for one call: dry by the window and by way of the wood. */
  function wayOut(voice, bus, sendBus) {
    const {db, far} = VOICES[voice], level = 10 ** (db / 20), place = between([-.05, .65]);
    const near = gain(level * (1 - far * .75), panned(place, bus)), away = gain(level * far * 2.2, sendBus);
    /** @type {(node: AudioNode, pan?: number) => void} */
    const send = (node, pan) => { node.connect(pan === undefined ? near : panned(pan, gain(level, bus))); node.connect(away); };
    const curve = values => Float32Array.from(values);
    const sine = (at, sec, hz) => { const o = ctx.createOscillator(); o.frequency.value = hz; o.start(at); o.stop(at + sec); return o; };
    return {
      random, between, pick: list => list[Math.floor(random() * list.length)],
      /** A pure note: its pitch through `pitch` (Hz) and its loudness through `loud`, evenly over `sec`. */
      tone(at, sec, pitch, loud, pan) {
        const o = sine(at, sec, pitch[0]), g = ctx.createGain(); g.gain.value = 0;
        o.frequency.setValueCurveAtTime(curve(pitch), at, sec); g.gain.setValueCurveAtTime(curve(loud), at, sec);
        o.connect(g); send(g, pan);
      },
      /** A note cut `hz` times a second, as a wing drawn over its file. */
      trill(at, sec, pitch, hz, loud) {
        const o = sine(at, sec, pitch), cut = ctx.createGain(), g = ctx.createGain(), beat = sine(at, sec, hz), depth = ctx.createGain();
        cut.gain.value = .5; depth.gain.value = .5; g.gain.value = 0;
        beat.connect(depth).connect(cut.gain); g.gain.setValueCurveAtTime(curve(loud), at, sec);
        o.connect(cut).connect(g); send(g);
      },
      /** A cicada's: a note of `hz` pulses a second, struck at each of `beats` ([s, loudness, pitch]) and ringing off with the time constant `ring`. */
      rasp(at, sec, pitch, hz, beats, ring) {
        const o = sine(at, sec, pitch), cut = ctx.createGain(), g = ctx.createGain(), beat = sine(at, sec, hz), depth = ctx.createGain();
        cut.gain.value = .6; depth.gain.value = .4; g.gain.value = 0;
        beat.connect(depth).connect(cut.gain);
        for (const [t, loud, bend] of beats) { g.gain.setTargetAtTime(loud, at + t, .008); g.gain.setTargetAtTime(0, at + t + .045, ring); o.frequency.setTargetAtTime(pitch * bend, at + t, .01); }
        o.connect(cut).connect(g); send(g);
      },
      /** Noise round `hz` that is never even: it beats `beat` times a second. */
      sizzle(at, sec, hz, q, beat, loud) {
        const source = ctx.createBufferSource(), band = ctx.createBiquadFilter(), cut = ctx.createGain(), g = ctx.createGain(), beats = sine(at, sec, beat), depth = ctx.createGain();
        source.buffer = pink; source.loop = true; band.type = 'bandpass'; band.frequency.value = hz; band.Q.value = q;
        cut.gain.value = .65; depth.gain.value = .35; g.gain.value = 0;
        beats.connect(depth).connect(cut.gain); g.gain.setValueCurveAtTime(curve(loud.map(v => v * 5)), at, sec); // a band of the noise holds little of it
        source.connect(band).connect(cut).connect(g); send(g);
        source.start(at, random() * AMBIENCE_SPEC.noiseSec); source.stop(at + sec);
      },
      /** A stroke of noise round `hz`; rise: the share of it that it takes to come up. */
      grain(at, sec, hz, q, loud, pan, rise = .1) {
        const source = ctx.createBufferSource(), g = ctx.createGain(), band = ctx.createBiquadFilter();
        source.buffer = pink; band.type = 'bandpass'; band.frequency.value = hz; band.Q.value = q; g.gain.value = 0;
        g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud * 3, at + sec * rise); g.gain.setTargetAtTime(0, at + sec * rise, sec * (1 - rise) / 4);
        source.connect(band).connect(g); send(g, pan);
        source.start(at, random() * (AMBIENCE_SPEC.noiseSec - sec - 1)); source.stop(at + sec * 1.6);
      },
    };
  }

  let key = '', nextGust = -Infinity;
  /** The callers of the scene on show: their own bus, so those of the last one can fade in the middle of a call. @type {{bus: GainNode, send: GainNode, next: Map<Voice, number>} | null} */
  let callers = null;
  function turn({season, slot}) {
    const t = ctx.currentTime, {leaves: kind, heard} = garden[season], leaf = LEAVES[kind ?? 'bare'], calm = !kind ? 0 : NIGHT.includes(slot) ? wind.night : 1;
    const glide = (param, value) => param.setTargetAtTime(value, t, turnSec / 2);
    glide(woodLevel.gain, wind.gain * leaf.wood * calm); glide(mapleLevel.gain, wind.gain * maple.gain * leaf.maple * calm);
    for (const band of woodBand) glide(band.frequency, leaf.woodHz);
    for (const band of mapleBand) glide(band.frequency, leaf.hz);
    for (const source of grains) glide(source.playbackRate, leaf.speed);
    if (callers) for (const node of [callers.bus, callers.send]) { node.gain.setTargetAtTime(0, t, turnSec / 4); setTimeout(() => node.disconnect(), (turnSec + aheadSec) * 2000); }
    const voices = /** @type {Voice[]} */ (Object.keys(heard).filter(voice => heard[voice].includes(slot)));
    // One after another, so that they do not all begin at once.
    callers = {bus: gain(1, out), send: gain(1, room), next: new Map(voices.map((voice, i) => [voice, t + between(firstSec) + i * between(firstSec) * 2]))};
  }

  return {
    /** To be called every `stepMs`: sets the wind to what is seen, and lays what is heard until the next call. @param {Scene} scene */
    step(scene) {
      const t = ctx.currentTime, now = `${scene.season}.${scene.slot}`;
      if (now !== key) { key = now; turn(scene); }
      if (t >= nextGust) {
        const strength = between(wind.strength), sec = between(wind.sec), stirred = Math.max(0, strength - maple.stir) / (1 - maple.stir);
        woodGust.gain.setTargetAtTime(strength ** 1.4, t, sec / 3);
        mapleGust.gain.setTargetAtTime(stirred ** 1.8, t + wind.cross, sec / 4);
        nextGust = t + sec;
      }
      for (const [voice, at] of callers.next) {
        if (at > t + aheadSec) continue;
        const end = VOICES[voice].lay(wayOut(voice, callers.bus, callers.send), Math.max(at, t + .02));
        callers.next.set(voice, end + between(VOICES[voice].rest));
      }
    },
    /** Nothing is heard of it any more. */
    end() { for (const source of beds) source.stop(); callers?.bus.disconnect(); callers?.send.disconnect(); for (const node of [woodLevel, mapleLevel, room]) node.disconnect(); },
  };
}
