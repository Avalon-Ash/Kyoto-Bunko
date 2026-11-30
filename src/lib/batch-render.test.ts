import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstBatchSize, renderCount, nextUnlocked, RENDER_ALL_BELOW, BATCH_SIZE, TWO_COLUMN_MIN_PX } from './batch-render';
import { MAX_ANIMATED_CARDS } from './card-fx';

test('firstBatchSize covers two screens and doubles on two columns', () => {
  assert.equal(firstBatchSize(375, 812), 12);
  assert.equal(firstBatchSize(1440, 900), 2 * Math.ceil(1800 / 180));
  assert.ok(firstBatchSize(375, 2000) >= 12);
});

test('the first batch counts two columns exactly where the stylesheet lays the cards in two columns', () => {
  const tall = 1024, oneColumn = firstBatchSize(TWO_COLUMN_MIN_PX - 1, tall);
  assert.equal(firstBatchSize(TWO_COLUMN_MIN_PX, tall), 2 * oneColumn, 'a portrait tablet at the breakpoint gets two columns of cards');
  // The mirror: the media query that turns .spot-grid into two columns starts at TWO_COLUMN_MIN_PX.
  const css = readFileSync(new URL('../bunko-ui.css', import.meta.url), 'utf8');
  const block = css.split(`@media (min-width:${TWO_COLUMN_MIN_PX}px) {`)[1]?.split(/\r?\n\}/)[0] ?? '';
  assert.match(block, /\.spot-grid \{ grid-template-columns:repeat\(2,/, 'bunko-ui.css lays .spot-grid in two columns from the same width');
});

test('every list that plays the entrance animation renders whole', () => {
  assert.equal(RENDER_ALL_BELOW, MAX_ANIMATED_CARDS);
  assert.equal(renderCount(MAX_ANIMATED_CARDS, 0, 12), MAX_ANIMATED_CARDS);
});

test('small lists render whole', () => {
  assert.equal(renderCount(RENDER_ALL_BELOW, 0, 12), RENDER_ALL_BELOW);
  assert.equal(renderCount(5, 0, 12), 5);
});

test('long lists start at the first batch and never exceed the total', () => {
  assert.equal(renderCount(104, 0, 12), 12);
  assert.equal(renderCount(104, 50, 12), 50);
  assert.equal(renderCount(104, 500, 12), 104);
});

test('nextUnlocked steps by a batch and stops at the total', () => {
  assert.equal(nextUnlocked(104, 12), 12 + BATCH_SIZE);
  assert.equal(nextUnlocked(104, 100), 104);
});
