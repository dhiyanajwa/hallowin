import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { moveIndex } from "../src/os/iconGrid.js";
// Feature: hallowin-phase2-desktop, Property 29: Icon grid navigation stays in range
// **Validates: Requirements 3.4**

const keyArb = fc.constantFrom("ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "Tab", "x");

test("Property 29: moveIndex always returns an index in [0, count-1]", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 60 }),
      fc.integer({ min: 1, max: 20 }),
      fc.integer({ min: -10, max: 100 }),
      fc.array(keyArb, { minLength: 1, maxLength: 40 }),
      (count, rows, start, keys) => {
        let idx = start;
        for (const k of keys) {
          idx = moveIndex(idx, k, { count, rows });
          assert.ok(Number.isInteger(idx) && idx >= 0 && idx <= count - 1);
        }
      }
    ),
    { numRuns: 100 }
  );
});

test("column-major: 3 icons, rows 6, Down moves 0 -> 1 -> 2 and stops", () => {
  const o = { count: 3, rows: 6 };
  assert.equal(moveIndex(0, "ArrowDown", o), 1);
  assert.equal(moveIndex(1, "ArrowDown", o), 2);
  assert.equal(moveIndex(2, "ArrowDown", o), 2);
  assert.equal(moveIndex(2, "ArrowUp", o), 1);
});

test("Right/Left move by one column", () => {
  const o = { count: 10, rows: 4 };
  assert.equal(moveIndex(1, "ArrowRight", o), 5);
  assert.equal(moveIndex(5, "ArrowLeft", o), 1);
  assert.equal(moveIndex(0, "Home", o), 0);
  assert.equal(moveIndex(0, "End", o), 9);
});
