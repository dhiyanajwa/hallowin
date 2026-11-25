import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import {
  nextHintLevel,
  visibleHints,
  HINT_TEXTS,
  MAX_HINT_LEVEL,
} from "../src/chapters/tutorial.js";

// Feature: hallowin-phase1-intro, Property 6: Hint progression is monotonic and capped
// **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5**

test("Property 6: n Hint clicks give level min(n,3) with accumulated hints", () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 50 }), (n) => {
      let level = 0;
      let prev = 0;
      for (let i = 0; i < n; i++) {
        level = nextHintLevel(level);
        assert.ok(level >= prev, "level never decreases");
        assert.ok(level <= MAX_HINT_LEVEL, "level never exceeds 3");
        prev = level;
      }
      assert.equal(level, Math.min(n, 3));

      const shown = visibleHints(level);
      assert.equal(shown.length, level);
      for (let k = 1; k <= level; k++) {
        assert.equal(shown[k - 1], HINT_TEXTS[k]);
      }
      if (level === 3) assert.equal(shown[2], 'print("open")');
    }),
    { numRuns: 100 },
  );
});
