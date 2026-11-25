import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { checkAnswer } from "../src/game/answerChecker.js";

// Feature: hallowin-phase1-intro, Property 1: Answer classification is total and exact
// **Validates: Requirements 6.2, 6.3, 6.5, 14.6**

const isExpected = (s) => s === "open" || s === "open\n";

test("Property 1: arbitrary strings are correct iff exactly 'open' or 'open\\n'", () => {
  fc.assert(
    fc.property(fc.string(), (s) => {
      assert.equal(checkAnswer(s).correct, isExpected(s));
    }),
    { numRuns: 200 }
  );
});

test("Property 1: near-miss strings around 'open' are classified exactly", () => {
  const ws = fc.stringOf(fc.constantFrom(" ", "\t", "\n", "\r"), { maxLength: 3 });
  const casing = fc
    .array(fc.boolean(), { minLength: 4, maxLength: 4 })
    .map((flags) => [...("open")].map((c, i) => (flags[i] ? c.toUpperCase() : c)).join(""));
  fc.assert(
    fc.property(ws, casing, fc.string({ maxLength: 4 }), ws, (pre, word, mid, post) => {
      for (const s of [pre + word + post, word + mid, mid + word]) {
        assert.equal(checkAnswer(s).correct, isExpected(s));
      }
    }),
    { numRuns: 300 }
  );
});

test("Property 1: 'open' with one trailing newline accepted, extra newline rejected", () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 5 }), (n) => {
      const s = "open" + "\n".repeat(n);
      assert.equal(checkAnswer(s).correct, n <= 1);
    }),
    { numRuns: 100 }
  );
});
