import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { checkOutput } from "../src/game/puzzle.js";
import { CHAPTER1_PUZZLE } from "../src/chapters/chapter1.js";

// Feature: hallowin-phase2-desktop, Property 27: Output check is exact
// **Validates: Requirements 8.8, 10.5**

const E = CHAPTER1_PUZZLE.expectedOutput;
const isExpected = (s) => s === E || s === E + "\n";

test("Property 27: arbitrary strings are correct iff s === E or s === E + newline", () => {
  fc.assert(
    fc.property(fc.string(), (s) => {
      assert.equal(checkOutput(s, E).correct, isExpected(s));
    }),
    { numRuns: 200 }
  );
});

test("Property 27: near-miss strings around E are classified exactly", () => {
  const ws = fc.stringOf(fc.constantFrom(" ", "\t", "\n", "\r"), { maxLength: 3 });
  fc.assert(
    fc.property(ws, fc.string({ maxLength: 3 }), ws, (pre, mid, post) => {
      for (const s of [pre + E + post, E + mid, mid + E, E.toUpperCase(), E + "\n\n"]) {
        assert.equal(checkOutput(s, E).correct, isExpected(s));
      }
    }),
    { numRuns: 200 }
  );
});

test("Property 27: E with n trailing newlines is correct iff n <= 1", () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 5 }), (n) => {
      assert.equal(checkOutput(E + "\n".repeat(n), E).correct, n <= 1);
    }),
    { numRuns: 100 }
  );
});
