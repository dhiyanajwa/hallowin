import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { migrateProgress } from '../src/game/progress.js';

// Feature: hallowin-phase2-desktop, Property 25: v1 to v2 migration keeps fields
// **Validates: Requirements 12.3**
const v1Arb = fc.record({
  version: fc.constant(1),
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: fc.integer({ min: 0, max: 3 }),
  tutorialComplete: fc.boolean(),
  calmMode: fc.boolean(),
});

test('Property 25: valid v1 keeps every value and new fields default', () => {
  fc.assert(
    fc.property(v1Arb, (v1) => {
      assert.deepEqual(migrateProgress(v1), {
        ...v1,
        version: 5,
        chapter1Complete: false,
        chapter1HintLevel: 0,
        chapter2Complete: false,
        chapter2HintLevel: 0,
        chapter3Complete: false,
        chapter3HintLevel: 0,
        chapter4Complete: false,
        chapter4HintLevel: 0,
        chapter5Complete: false,
        chapter5HintLevel: 0,
        chapter6Complete: false,
        chapter6HintLevel: 0,
        endingChosen: null,
        shownQuestIds: [],
      });
    }),
    { numRuns: 100 },
  );
});
