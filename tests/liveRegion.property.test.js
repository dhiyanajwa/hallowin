import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { createLiveRegion } from "../src/game/liveRegion.js";

// Feature: hallowin-phase1-intro, Property 16: Every Feedback_Message is announced verbatim
// **Validates: Requirements 7.5**

test("Property 16: announced content equals the message text exactly", () => {
  fc.assert(
    fc.property(fc.array(fc.string({ unit: "binary" }), { minLength: 1, maxLength: 10 }), (messages) => {
      const element = { textContent: "" };
      const region = createLiveRegion(element);
      for (const text of messages) {
        region.announce(text);
        assert.equal(element.textContent, text);
      }
    }),
    { numRuns: 200 }
  );
});

test("Property 16: repeating identical text still ends with that exact text", () => {
  fc.assert(
    fc.property(fc.string(), (text) => {
      const element = { textContent: "" };
      const region = createLiveRegion(element);
      region.announce(text);
      region.announce(text);
      assert.equal(element.textContent, text);
    }),
    { numRuns: 100 }
  );
});

test("clear() empties the region", () => {
  const element = { textContent: "hello" };
  createLiveRegion(element).clear();
  assert.equal(element.textContent, "");
});
