import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { shouldRestoreMira } from "../src/game/teamRestore.js";

// Feature: hallowin-arg-layer, Property 2: For any input (any value, any string, any JSON text), shouldRestoreMira returns a boolean without throwing, and returns false for every non-string.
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
      if (typeof raw !== "string") assert.equal(result, false);
    }),
    { numRuns: 200 },
  );
});
