import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { readSavedProgress } from "../src/game/teamRestore.js";
import { STORAGE_KEY } from "../src/game/progress.js";

// Feature: hallowin-arg-layer, Property 5: For any storage value (missing, wrongly typed, throwing, or returning any value), readSavedProgress never throws, returns the stored string or null, and never writes to storage.
// **Validates: Requirements 4.5, 4.6**

// What a fake getItem does: return a value, or throw.
const getItemBehavior = fc.oneof(
  fc.record({ kind: fc.constant("return"), value: fc.oneof(fc.string(), fc.anything()) }),
  fc.record({ kind: fc.constant("throw") }),
);

// A storage-like object that records every call, plus how it was built.
const recordingStorageArb = fc
  .record({ behavior: getItemBehavior, throwingGetter: fc.boolean() })
  .map(({ behavior, throwingGetter }) => {
    const calls = [];
    const getItem = (key) => {
      calls.push(["getItem", key]);
      if (behavior.kind === "throw") throw new Error("blocked");
      return behavior.value;
    };
    const storage = {
      setItem: (...a) => calls.push(["setItem", ...a]),
      removeItem: (...a) => calls.push(["removeItem", ...a]),
      clear: () => calls.push(["clear"]),
    };
    if (throwingGetter) {
      Object.defineProperty(storage, "getItem", {
        get() { throw new Error("getter blocked"); },
      });
    } else {
      storage.getItem = getItem;
    }
    return { storage, calls, behavior, throwingGetter };
  });

test("Property 5: any non-storage value gives null without throwing", () => {
  fc.assert(
    fc.property(fc.anything(), (value) => {
      let result;
      assert.doesNotThrow(() => { result = readSavedProgress(value); });
      assert.ok(result === null || typeof result === "string");
    }),
    { numRuns: 200 },
  );
});

test("Property 5: a storage object is read once under the game key and never written", () => {
  fc.assert(
    fc.property(recordingStorageArb, ({ storage, calls, behavior, throwingGetter }) => {
      let result;
      assert.doesNotThrow(() => { result = readSavedProgress(storage); });
      const ok = !throwingGetter && behavior.kind === "return" && typeof behavior.value === "string";
      assert.equal(result, ok ? behavior.value : null);
      // Only reads, and only the game's key.
      for (const call of calls) assert.deepEqual(call, ["getItem", STORAGE_KEY]);
      assert.ok(calls.length <= 1);
    }),
    { numRuns: 200 },
  );
});
