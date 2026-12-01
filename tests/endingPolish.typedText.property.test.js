import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { typedLines, typedPrefix, MIRA_MESSAGE, UNKNOWN_TEXT } from "../src/game/ending.js";
// Feature: hallowin-ending-polish, Property 2: typedLines matches typedPrefix and only reveals prefixes
// **Validates: Requirements 8.2, 8.3, 8.4, 16.2**

const FIXED_TEXTS = [MIRA_MESSAGE, UNKNOWN_TEXT];

// Any string: plain, full unicode (fast-check 3.22+ `unit: "binary"`), or many lines.
const textArb = fc.oneof(
  fc.string(),
  fc.string({ unit: "binary" }),
  fc.array(fc.string({ maxLength: 8 }), { maxLength: 12 }).map((lines) => lines.join("\n")),
  fc.constantFrom(...FIXED_TEXTS)
);

// Finite counts (negative, zero, fractional, huge) and NaN; ±Infinity is an example test.
const countArb = fc.oneof(
  fc.integer({ min: -50, max: 400 }),
  fc.integer(),
  fc.double({ noDefaultInfinity: true }),
  fc.constant(Number.NaN),
  fc.maxSafeInteger(),
  fc.constantFrom(Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER, Number.MAX_VALUE, -Number.MAX_VALUE, 1e300)
);

// Checks every Property 2 clause for one text and count.
function checkTyped(text, count) {
  const lines = typedLines(text, count);
  const joined = lines.join("\n");
  assert.equal(joined, typedPrefix(text, count));
  assert.ok(text.startsWith(joined), "joined lines are a prefix of the text");
  const full = text.split("\n");
  const last = lines.length - 1;
  assert.ok(last < full.length, "no more lines than the full text");
  for (let i = 0; i < last; i++) assert.equal(lines[i], full[i]);
  assert.ok(full[last].startsWith(lines[last]), "last line is a prefix of its full line");
}

test("Property 2: typedLines matches typedPrefix for any text and finite or NaN count", () => {
  fc.assert(
    fc.property(textArb, countArb, (text, count) => checkTyped(text, count)),
    { numRuns: 200 }
  );
});

test("Property 2: typedLines returns [\"\"] for any non-string text", () => {
  const nonString = fc.anything().filter((v) => typeof v !== "string");
  fc.assert(
    fc.property(nonString, countArb, (text, count) => {
      assert.deepEqual(typedLines(text, count), [""]);
    }),
    { numRuns: 200 }
  );
});

test("Property 2: every integer count from 0 to the length of both fixed texts", () => {
  for (const text of FIXED_TEXTS) {
    for (let n = 0; n <= text.length; n++) checkTyped(text, n);
    assert.equal(typedLines(text, text.length).join("\n"), text);
  }
});
