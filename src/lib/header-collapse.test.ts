import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COLLAPSE_DOWN_DELTA_PX,
  COLLAPSE_TOP_PX,
  EXPAND_UP_DELTA_PX,
  INITIAL_HEADER_SCROLL,
  stepHeaderCollapse,
} from './header-collapse';

const LONG_LIST = { scrollHeight: 1600, clientHeight: 400, collapsibleHeight: 140 };

test('collapses on downward scroll past thresholds and expands on upward scroll or top', () => {
  let state = stepHeaderCollapse(INITIAL_HEADER_SCROLL, { ...LONG_LIST, scrollTop: 0 });
  assert.equal(state.collapsed, false);

  // Within top zone: never collapses.
  state = stepHeaderCollapse(state, { ...LONG_LIST, scrollTop: COLLAPSE_TOP_PX });
  assert.equal(state.collapsed, false);

  // Scroll down past COLLAPSE_TOP_PX by COLLAPSE_DOWN_DELTA_PX -> collapses.
  state = stepHeaderCollapse(state, { ...LONG_LIST, scrollTop: COLLAPSE_TOP_PX + COLLAPSE_DOWN_DELTA_PX });
  assert.equal(state.collapsed, true);

  // Small upward jitter below EXPAND_UP_DELTA_PX keeps collapsed.
  state = stepHeaderCollapse(state, { ...LONG_LIST, scrollTop: state.lastScrollTop - (EXPAND_UP_DELTA_PX - 4) });
  assert.equal(state.collapsed, true);

  // Continuing upward past EXPAND_UP_DELTA_PX expands again.
  state = stepHeaderCollapse(state, { ...LONG_LIST, scrollTop: state.lastScrollTop - 8 });
  assert.equal(state.collapsed, false);
});

test('does not collapse short lists whose overflow cannot absorb the header height', () => {
  const shortList = { scrollHeight: 520, clientHeight: 400, collapsibleHeight: 140 };
  let state = stepHeaderCollapse(INITIAL_HEADER_SCROLL, { ...shortList, scrollTop: 0 });
  state = stepHeaderCollapse(state, { ...shortList, scrollTop: 110 });
  assert.equal(state.collapsed, false);
});

test('does not flicker open when clientHeight grows and clamps scrollTop after collapsing', () => {
  let state = stepHeaderCollapse(INITIAL_HEADER_SCROLL, { ...LONG_LIST, scrollTop: 1100 });
  state = stepHeaderCollapse(state, { ...LONG_LIST, scrollTop: 1160 });
  assert.equal(state.collapsed, true);

  // Header collapsed -> viewport grew from 400 to 540 -> browser clamped scrollTop from 1160 to 1060.
  state = stepHeaderCollapse(state, { scrollHeight: 1600, clientHeight: 540, collapsibleHeight: 140, scrollTop: 1060 });
  assert.equal(state.collapsed, true);

  // Returning to top still expands.
  state = stepHeaderCollapse(state, { scrollHeight: 1600, clientHeight: 540, collapsibleHeight: 140, scrollTop: 0 });
  assert.equal(state.collapsed, false);
});
