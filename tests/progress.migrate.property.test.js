import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { PROGRESS_VERSION, deserializeProgress, migrateProgress } from '../src/game/progress.js';

// Feature: hallowin-phase2-desktop, Property 24: Progress migration never throws and always yields valid v2
// **Validates: Requirements 12.4**
const isValidV7 = (p) =>
  p !== null &&
  typeof p === 'object' &&
  p.version === PROGRESS_VERSION &&
  PROGRESS_VERSION === 8 &&
  [
    'bootSeen',
    'stickyDismissed',
    'tutorialComplete',
    'chapter1Complete',
    'chapter2Complete',
    'chapter3Complete',
    'chapter4Complete',
    'chapter5Complete',
    'chapter6Complete',
    'calmMode',
  ].every((k) => typeof p[k] === 'boolean') &&
  [
    p.hintLevel,
    p.chapter1HintLevel,
    p.chapter2HintLevel,
    p.chapter3HintLevel,
    p.chapter4HintLevel,
    p.chapter5HintLevel,
    p.chapter6HintLevel,
  ].every((n) => Number.isInteger(n) && n >= 0 && n <= 3) &&
  ['A', 'B', null].includes(p.endingChosen) &&
  Array.isArray(p.shownQuestIds) &&
  Array.isArray(p.shownThoughtIds) &&
  Array.isArray(p.shownScareIds) &&
  (p.lastSeenAt === null || Number.isFinite(p.lastSeenAt)) &&
  Object.keys(p).join() ===
    'version,bootSeen,stickyDismissed,hintLevel,tutorialComplete,chapter1Complete,chapter1HintLevel,' +
      'chapter2Complete,chapter2HintLevel,chapter3Complete,chapter3HintLevel,' +
      'chapter4Complete,chapter4HintLevel,chapter5Complete,chapter5HintLevel,' +
      'chapter6Complete,chapter6HintLevel,endingChosen,shownQuestIds,shownThoughtIds,' +
      'shownScareIds,lastSeenAt,calmMode';

test('Property 24: arbitrary JSON values migrate to valid v8', () => {
  fc.assert(
    fc.property(fc.jsonValue(), (v) => {
      assert.ok(isValidV7(migrateProgress(v)));
      assert.ok(isValidV7(deserializeProgress(JSON.stringify(v))));
    }),
    { numRuns: 100 },
  );
});

test('Property 24: arbitrary strings deserialize to valid v8', () => {
  fc.assert(
    fc.property(fc.string(), (s) => {
      assert.ok(isValidV7(deserializeProgress(s)));
    }),
    { numRuns: 100 },
  );
});
