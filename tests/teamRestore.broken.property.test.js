import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { shouldRestoreMira } from "../src/game/teamRestore.js";

// Feature: hallowin-arg-layer, Property 3: For any valid v5 save with endingChosen "A" (Ending_A), removing one required field or giving it a wrong type makes shouldRestoreMira return false.
// **Validates: Requirements 4.3, 6.1**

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

const REQUIRED_KEYS = [
  "version", "bootSeen", "stickyDismissed", "hintLevel", "tutorialComplete",
  "chapter1Complete", "chapter1HintLevel",
  "chapter2Complete", "chapter2HintLevel", "chapter3Complete", "chapter3HintLevel",
  "chapter4Complete", "chapter4HintLevel", "chapter5Complete", "chapter5HintLevel",
  "chapter6Complete", "chapter6HintLevel", "endingChosen", "calmMode",
];

test("Property 3: removing a required field or breaking its type is never restored", () => {
  const brokenArb = fc
    .tuple(validV5Arb, fc.constantFrom(...REQUIRED_KEYS), fc.boolean())
    .map(([save, key, drop]) => {
      const copy = { ...save, endingChosen: "A" };
      if (drop) delete copy[key];
      else copy[key] = "broken";
      return JSON.stringify(copy);
    });
  fc.assert(
    fc.property(brokenArb, (raw) => {
      assert.equal(shouldRestoreMira(raw), false);
    }),
    { numRuns: 200 },
  );
});
