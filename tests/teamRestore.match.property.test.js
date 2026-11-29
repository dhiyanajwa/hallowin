import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { shouldRestoreMira } from "../src/game/teamRestore.js";

// Feature: hallowin-arg-layer, Property 1: For any valid v5 save, shouldRestoreMira returns true exactly when the save's endingChosen is "A" (Ending_A).
// **Validates: Requirements 4.1, 4.2, 6.1**

// Any valid v5 save, with any endingChosen value.
const validV5Arb = fc.record({
  version: fc.constant(5),
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: fc.integer({ min: 0, max: 3 }),
  tutorialComplete: fc.boolean(),
  chapter1Complete: fc.boolean(),
  chapter1HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter2Complete: fc.boolean(),
  chapter2HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter3Complete: fc.boolean(),
  chapter3HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter4Complete: fc.boolean(),
  chapter4HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter5Complete: fc.boolean(),
  chapter5HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter6Complete: fc.boolean(),
  chapter6HintLevel: fc.integer({ min: 0, max: 3 }),
  endingChosen: fc.constantFrom("A", "B", null),
  shownQuestIds: fc.array(fc.string(), { maxLength: 5 }),
  calmMode: fc.boolean(),
});

test("Property 1: a valid save is restored exactly when endingChosen is A", () => {
  fc.assert(
    fc.property(validV5Arb, (save) => {
      assert.equal(shouldRestoreMira(JSON.stringify(save)), save.endingChosen === "A");
    }),
    { numRuns: 200 },
  );
});
