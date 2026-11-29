import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { shouldRestoreMira } from "../src/game/teamRestore.js";

// Feature: hallowin-arg-layer, Property 4: Older saves follow the game's migration. For any valid v2 save, shouldRestoreMira returns its chapter1Complete value. For any valid v1 save (no Chapter 1 yet), it returns false.
// **Validates: Requirements 4.1, 4.2**

// A valid Phase 1 save.
const v1Arb = fc.record({
  version: fc.constant(1),
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: fc.integer({ min: 0, max: 3 }),
  tutorialComplete: fc.boolean(),
  calmMode: fc.boolean(),
});

// A valid Phase 2 save.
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

test("Property 4: a v2 save is restored exactly when chapter1Complete is true", () => {
  fc.assert(
    fc.property(v2Arb, (save) => {
      assert.equal(shouldRestoreMira(JSON.stringify(save)), save.chapter1Complete);
    }),
    { numRuns: 200 },
  );
});

test("Property 4: a v1 save is never restored", () => {
  fc.assert(
    fc.property(v1Arb, (save) => {
      assert.equal(shouldRestoreMira(JSON.stringify(save)), false);
    }),
    { numRuns: 200 },
  );
});
