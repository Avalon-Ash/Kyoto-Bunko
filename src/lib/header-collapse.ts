/**
 * Pure scroll state machine for collapsing the volume header (heading + filter strips) while reading a list.
 * Kept outside React so thresholds and anti-oscillation guards can be tested directly.
 */

/** Within this distance from the top of the list, the header is always expanded. */
export const COLLAPSE_TOP_PX = 48;
/** Accumulated downward scroll past COLLAPSE_TOP_PX needed before collapsing (avoids accidental jitters). */
export const COLLAPSE_DOWN_DELTA_PX = 24;
/** Accumulated upward scroll needed before expanding again (avoids touch bounce flicker). */
export const EXPAND_UP_DELTA_PX = 16;
/** Extra scrollable margin required beyond the collapsible height so collapsing cannot clamp scrollTop to 0. */
export const COLLAPSE_OVERFLOW_BUFFER_PX = 16;

export interface HeaderScrollState {
  collapsed: boolean;
  lastScrollTop: number;
  lastClientHeight: number;
  /** Accumulated scroll delta in the current direction (> 0 downward, < 0 upward). */
  travel: number;
}

export interface HeaderScrollSample {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  /** Measured height of the collapsible section when expanded (0 if unknown). */
  collapsibleHeight: number;
}

export const INITIAL_HEADER_SCROLL: HeaderScrollState = {
  collapsed: false,
  lastScrollTop: 0,
  lastClientHeight: 0,
  travel: 0,
};

/**
 * Advances the header collapse state on a list scroll event.
 * Ignores browser scrollTop clamps caused by clientHeight changing while the header itself collapses/expands.
 */
export function stepHeaderCollapse(prev: HeaderScrollState, sample: HeaderScrollSample): HeaderScrollState {
  const scrollTop = Math.max(0, sample.scrollTop);
  const { scrollHeight, clientHeight, collapsibleHeight } = sample;

  // First observation or viewport height changed (e.g. header mid-transition or window resize):
  // resync baselines without treating a clamped scrollTop shift as user scrolling.
  if (prev.lastClientHeight === 0 || prev.lastClientHeight !== clientHeight) {
    const collapsed = scrollTop <= COLLAPSE_TOP_PX ? false : prev.collapsed;
    return { collapsed, lastScrollTop: scrollTop, lastClientHeight: clientHeight, travel: 0 };
  }

  if (scrollTop <= COLLAPSE_TOP_PX) {
    return { collapsed: false, lastScrollTop: scrollTop, lastClientHeight: clientHeight, travel: 0 };
  }

  const delta = scrollTop - prev.lastScrollTop;
  if (delta === 0) return prev;

  // Reset travel when scroll direction reverses.
  const travel = (prev.travel > 0 && delta < 0) || (prev.travel < 0 && delta > 0)
    ? delta
    : prev.travel + delta;

  if (!prev.collapsed && travel >= COLLAPSE_DOWN_DELTA_PX) {
    const maxScroll = scrollHeight - clientHeight;
    const minOverflow = Math.max(collapsibleHeight, 0) + COLLAPSE_TOP_PX + COLLAPSE_OVERFLOW_BUFFER_PX;
    if (maxScroll > minOverflow) {
      return { collapsed: true, lastScrollTop: scrollTop, lastClientHeight: clientHeight, travel: 0 };
    }
  }

  if (prev.collapsed && travel <= -EXPAND_UP_DELTA_PX) {
    return { collapsed: false, lastScrollTop: scrollTop, lastClientHeight: clientHeight, travel: 0 };
  }

  return { collapsed: prev.collapsed, lastScrollTop: scrollTop, lastClientHeight: clientHeight, travel };
}

/** A window this low leaves the map too little height under the full header. */
const lowWindow = () => window.matchMedia('(max-height: 540px)');
export const isLowWindow = () => lowWindow().matches;
export function watchLowWindow(changed: () => void) {
  const query = lowWindow();
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
}
