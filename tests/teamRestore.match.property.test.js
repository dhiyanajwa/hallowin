import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { shouldRestoreMira } from "../src/game/teamRestore.js";

// Feature: hallowin-arg-layer, Property 1: For any valid v3 save, shouldRestoreMira returns exactly the save's chapter1Complete value.
// **Validates: Requirements 4.1, 4.2, 6.1**

// Any valid v3 save, with any chapter1Complete value.
const validV3Arb = fc.record({
  version: fc.constant(3),
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: fc.integer({ min: 0, max: 3 }),
  tutorialComplete: fc.boolean(),
  chapter1Complete: fc.boolean(),
  chapter1HintLevel: fc.integer({ min: 0, max: 3 }),
  shownQuestIds: fc.array(fc.string(), { maxLength: 5 }),
  calmMode: fc.boolean(),
});

test("Property 1: a valid save is restored exactly when chapter1Complete is true", () => {
  fc.assert(
    fc.property(validV3Arb, (save) => {
      assert.equal(shouldRestoreMira(JSON.stringify(save)), save.chapter1Complete);
    }),
    { numRuns: 200 },
  );
});
