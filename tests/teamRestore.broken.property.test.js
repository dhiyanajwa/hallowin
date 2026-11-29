import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { shouldRestoreMira } from "../src/game/teamRestore.js";

// Feature: hallowin-arg-layer, Property 3: For any valid v3 save with chapter1Complete true, removing one required field or giving it a wrong type makes shouldRestoreMira return false.
// **Validates: Requirements 4.3, 6.1**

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

const REQUIRED_KEYS = [
  "version", "bootSeen", "stickyDismissed", "hintLevel", "tutorialComplete",
  "chapter1Complete", "chapter1HintLevel", "calmMode",
];

test("Property 3: removing a required field or breaking its type is never restored", () => {
  const brokenArb = fc
    .tuple(validV3Arb, fc.constantFrom(...REQUIRED_KEYS), fc.boolean())
    .map(([save, key, drop]) => {
      const copy = { ...save, chapter1Complete: true };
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
