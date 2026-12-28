/**
 * The loading page (index.html #opening) stands before the page until all of the first view is here, then opens on it
 * (docs/adr/0061). This is the one place that says what is waited for; whoever brings a part says so with `arrived`.
 */

/** words: the page and its type. room, engine, box: the study's (study.js onArrive). */
export type Part = 'words' | 'room' | 'engine' | 'box';

/** From the start of the visit (index.html <html>, where it also bounds the wait for this code). Then the page opens with what it has; the rest comes in as it does after a change of cabinet. */
const longestWaitMs = () => Number(document.documentElement.dataset.longestWait);
/** The loading page fades over this long. */
const FADE_MS = 500;
/** The word that it is done stays this long, for a screen reader to come to it. */
const SAID_MS = 5000;

const came = new Set<Part>();
let wanted: readonly Part[] | null = null;
let open = false;
let tellOpened = () => {};
/** Resolves when the page opens: for what is only worth doing once it can be seen, or must not compete with the first view. */
export const opened = new Promise<void>(resolve => { tellOpened = resolve; });

const veil = () => document.getElementById('opening');

function openPage() {
  if (open) return;
  open = true;
  document.getElementById('root')?.removeAttribute('inert');
  tellOpened();
  const page = veil(), said = document.getElementById('opening-said');
  if (said) {
    if (said.textContent) said.textContent = said.dataset.done!; // only to whom "loading" was said
    setTimeout(() => said.remove(), SAID_MS);
  }
  if (!page) return;
  page.style.pointerEvents = 'none';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) page.remove();
  else void page.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: 'ease-out' }).finished.finally(() => page.remove());
}

function sync() {
  if (open || !wanted) return;
  const here = wanted.filter(part => came.has(part)).length;
  // The page's own code is the first thing to have come.
  const share = (1 + here) / (1 + wanted.length), line = veil()?.querySelector<HTMLElement>('[role=progressbar]');
  line?.style.setProperty('--come', String(share));
  line?.setAttribute('aria-valuenow', String(Math.round(100 * share)));
  // Two frames on, what came last has been drawn.
  if (here === wanted.length) requestAnimationFrame(() => requestAnimationFrame(openPage));
}

/** The first view is up and says what it is made of. */
export function openWith(parts: readonly Part[]) {
  if (wanted) return;
  wanted = parts;
  document.documentElement.dataset.opening = 'waiting'; // index.html: the page's code is here
  setTimeout(openPage, Math.max(0, longestWaitMs() - performance.now()));
  sync();
}

export function arrived(part: Part) {
  came.add(part);
  sync();
}

/** The type of the words now on the page. Its style sheet comes without holding up the loading page: it is for print until it is here (index.html). */
export async function typeArrived() {
  const sheet = document.querySelector<HTMLLinkElement>('link[rel=stylesheet][href*="fonts.googleapis"]');
  if (sheet?.media === 'print') await new Promise(done => { sheet.addEventListener('load', done); sheet.addEventListener('error', done); });
  void document.body.offsetWidth; // laid out in it, so that the files it needs are being fetched
  await document.fonts?.ready;
  arrived('words');
}
