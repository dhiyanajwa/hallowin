import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { defaultProgress, resetProgressObject } from '../src/game/progress.js';

// Feature: hallowin-phase2-desktop, Property 26: Reset keeps only Calm Mode (v2)
// **Validates: Requirements 12.7**
const v2Arb = fc.record({
  version: fc.constant(2),
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: fc.integer({ min: 0, max: 3 }),
  tutorialComplete: fc.boolean(),
  chapter1Complete: fc.boolean(),
  chapter1HintLevel: fc.integer({ min: 0, max: 3 }),
  calmMode: fc.boolean(),
});

test('Property 26: reset returns defaults with the same calmMode', () => {
  fc.assert(
    fc.property(v2Arb, (p) => {
      assert.deepEqual(resetProgressObject(p), defaultProgress(p.calmMode));
    }),
    { numRuns: 100 },
  );
});
