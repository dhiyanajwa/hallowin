import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { CONSOLE_LINES } from "../src/game/devConsole.js";

// Feature: hallowin-arg-layer, Property 7: For any sequence of logConsoleMessage calls with working, throwing, or missing loggers, no call throws, only the first call tries to log, and a working first logger gets the three lines in order with one log call each.
// **Validates: Requirements 1.1, 1.2, 1.3**

// One logger kind per call. "throwsAt" throws on the given line (0 to 2).
const loggerSpecArb = fc.oneof(
  fc.record({ kind: fc.constant("working") }),
  fc.record({ kind: fc.constant("throwsAt"), line: fc.integer({ min: 0, max: CONSOLE_LINES.length - 1 }) }),
  fc.record({ kind: fc.constantFrom("null", "empty", "notFunction") }),
);

// Builds a logger from its spec. Every log() call is recorded with its call index.
function makeLogger(spec, callIndex, calls) {
  if (spec.kind === "null") return null;
  if (spec.kind === "empty") return {};
  if (spec.kind === "notFunction") return { log: 42 };
  let line = 0;
  return {
    log(...args) {
      calls.push({ callIndex, args });
      if (spec.kind === "throwsAt" && line === spec.line) throw new Error("console broke");
      line += 1;
    },
  };
}

// Each run imports a fresh module instance, so the once flag starts unset,
// like a new page load.
let load = 0;
const freshModule = () => import(`../src/game/devConsole.js?load=${load++}`);

test("Property 7: the console message is tried at most once per page load and never throws", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(loggerSpecArb, { minLength: 1, maxLength: 6 }), async (specs) => {
      const { logConsoleMessage } = await freshModule();
      const calls = [];
      const results = specs.map((spec, i) => {
        const logger = makeLogger(spec, i, calls);
        let result;
        assert.doesNotThrow(() => { result = logConsoleMessage(logger); });
        return result;
      });

      // Only the first call may log, and only it may return true.
      assert.ok(calls.every((c) => c.callIndex === 0));
      for (const r of results.slice(1)) assert.equal(r, false);

      const first = specs[0];
      if (first.kind === "working") {
        assert.equal(results[0], true);
        assert.deepEqual(calls.map((c) => c.args), CONSOLE_LINES.map((line) => [line]));
      } else if (first.kind === "throwsAt") {
        assert.equal(results[0], false);
        // Lines up to and including the throwing one were tried, in order.
        assert.deepEqual(
          calls.map((c) => c.args),
          CONSOLE_LINES.slice(0, first.line + 1).map((line) => [line]),
        );
      } else {
        assert.equal(results[0], false);
        assert.equal(calls.length, 0);
      }
    }),
    { numRuns: 200 },
  );
});
