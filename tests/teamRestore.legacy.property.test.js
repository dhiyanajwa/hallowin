import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { shouldRestoreMira } from "../src/game/teamRestore.js";

// Feature: hallowin-arg-layer, Property 4: Older saves follow the game's migration. Valid v1 to v4 saves have no Ending_Choice, so shouldRestoreMira returns false for every one of them, whatever the chapter flags say.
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

// A valid Phase 3 save.
const v3Arb = fc.record({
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

// A valid Chapters 2 and 3 save.
const v4Arb = fc.record({
  version: fc.constant(4),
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
  shownQuestIds: fc.array(fc.string(), { maxLength: 5 }),
  calmMode: fc.boolean(),
});

test("Property 4: a v2 save is never restored, even with chapter1Complete true", () => {
  fc.assert(
    fc.property(v2Arb, (save) => {
      assert.equal(shouldRestoreMira(JSON.stringify(save)), false);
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

test("Property 4: v3 and v4 saves are never restored", () => {
  fc.assert(
    fc.property(fc.oneof(v3Arb, v4Arb), (save) => {
      assert.equal(shouldRestoreMira(JSON.stringify(save)), false);
    }),
    { numRuns: 200 },
  );
});
