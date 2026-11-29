import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { shouldRestoreMira } from "../src/game/teamRestore.js";

const runs = { numRuns: 200 };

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

// Feature: hallowin-arg-layer, Property 1: restored exactly when chapter1Complete is true
// **Validates: Requirements 4.2, 6.1**
test("Property 1: a valid save is restored exactly when chapter1Complete is true", () => {
  fc.assert(
    fc.property(validV3Arb, (save) => {
      assert.equal(shouldRestoreMira(JSON.stringify(save)), save.chapter1Complete);
    }),
    runs,
  );
});

// Feature: hallowin-arg-layer, Property 2: corrupt data never throws and is never restored by accident
// **Validates: Requirements 4.3, 6.1**
test("Property 2: any string or JSON value never throws and returns a boolean", () => {
  const anyInput = fc.oneof(
    fc.string(),
    fc.json(),
    fc.anything(),
    fc.jsonValue().map((v) => JSON.stringify(v)),
  );
  fc.assert(
    fc.property(anyInput, (raw) => {
      let result;
      assert.doesNotThrow(() => { result = shouldRestoreMira(raw); });
      assert.equal(typeof result, "boolean");
    }),
    runs,
  );
});

// Feature: hallowin-arg-layer, Property 3: a save with a missing or mistyped field is never restored
// **Validates: Requirements 4.3, 6.1**
test("Property 3: removing a required field or breaking its type is never restored", () => {
  const keys = ["version", "bootSeen", "stickyDismissed", "hintLevel", "tutorialComplete", "chapter1Complete", "chapter1HintLevel", "calmMode"];
  const brokenArb = fc
    .tuple(validV3Arb, fc.constantFrom(...keys), fc.boolean())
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
    runs,
  );
});
