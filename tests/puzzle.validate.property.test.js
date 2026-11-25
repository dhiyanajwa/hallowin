import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { validatePuzzleDefinition } from "../src/game/puzzle.js";
import { CHAPTER1_PUZZLE } from "../src/chapters/chapter1.js";

// Feature: hallowin-phase2-desktop, Property 32: Puzzle definition validation is total
// **Validates: Requirements 8.2, 8.3**

test("Property 32: never throws and always returns an array for any input", () => {
  fc.assert(
    fc.property(fc.anything(), (def) => {
      const out = validatePuzzleDefinition(def);
      assert.ok(Array.isArray(out));
    }),
    { numRuns: 200 }
  );
});

test("Property 32: never throws for throwing getters and proxies", () => {
  const hostile = new Proxy({}, { get() { throw new Error("boom"); } });
  assert.ok(Array.isArray(validatePuzzleDefinition(hostile)));
  fc.assert(
    fc.property(fc.object(), (o) => {
      assert.ok(Array.isArray(validatePuzzleDefinition(o)));
    }),
    { numRuns: 100 }
  );
});

test("Property 32: the Chapter 1 definition has no problems", () => {
  assert.deepEqual(validatePuzzleDefinition(CHAPTER1_PUZZLE), []);
});

test("Property 32: hints length other than 3 yields a problem", () => {
  fc.assert(
    fc.property(
      fc.array(fc.string(), { maxLength: 8 }).filter((h) => h.length !== 3),
      (hints) => {
        const problems = validatePuzzleDefinition({ ...CHAPTER1_PUZZLE, hints });
        assert.ok(problems.length > 0);
      }
    ),
    { numRuns: 100 }
  );
});
