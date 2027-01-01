// The handoff says only what is now and what comes next (ADR 0073): finished rounds belong to git, rules to the PRD, the ADRs and DECISIONS.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const MAX_LINES = 80, MAX_CHARS = 5000; // it had grown to 174 lines and 34,800 characters before this was here
test('the handoff stays short', () => {
  const text = readFileSync(new URL('../docs/HANDOFF.md', import.meta.url), 'utf8'), lines = text.trimEnd().split(/\r?\n/).length;
  assert.ok(lines <= MAX_LINES && text.length <= MAX_CHARS, `docs/HANDOFF.md has ${lines} lines and ${text.length} characters (at most ${MAX_LINES} and ${MAX_CHARS}): move what is done or settled out of it`);
});
