import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { buildFeedback } from "../src/chapters/tutorial.js";

// Feature: hallowin-phase1-intro, Property 15: Error feedback includes type, message, and line number
// **Validates: Requirements 7.2, 7.3**

test("Property 15: error feedback contains errorType and message", () => {
  fc.assert(
    fc.property(fc.string({ minLength: 1 }), fc.string(), (errorType, message) => {
      const text = buildFeedback({ type: "error", errorType, message });
      assert.ok(text.includes(errorType));
      assert.ok(text.includes(message));
    }),
    { numRuns: 200 }
  );
});

test("Property 15: SyntaxError feedback also contains the line number", () => {
  fc.assert(
    fc.property(fc.string(), fc.integer({ min: 1, max: 100000 }), (message, lineNumber) => {
      const text = buildFeedback({ type: "error", errorType: "SyntaxError", message, lineNumber });
      assert.ok(text.includes("SyntaxError"));
      assert.ok(text.includes(message));
      assert.ok(text.includes(String(lineNumber)));
    }),
    { numRuns: 200 }
  );
});
