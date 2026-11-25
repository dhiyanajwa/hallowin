import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import {
  createScareGate,
  registerScare,
  fireScare,
  setScareGate,
  clearScares,
} from "../src/game/scares.js";

// Feature: hallowin-phase1-intro, Property 8: Calm Mode suppresses every registered scare
// **Validates: Requirements 10.2, 10.3**

beforeEach(() => clearScares());

const scareNames = fc.uniqueArray(fc.string({ minLength: 1, maxLength: 12 }), {
  minLength: 1,
  maxLength: 8,
});

test("Property 8: no registered scare has any effect while Calm Mode is on", () => {
  fc.assert(
    fc.property(
      scareNames,
      fc.integer({ min: 0, max: 1_000_000 }),
      fc.option(fc.integer({ min: 0, max: 1_000_000 }), { nil: null }),
      (names, attemptTime, keystrokeTime) => {
        clearScares();
        let clock = 0;
        const gate = createScareGate({ now: () => clock, isCalmMode: () => true });
        setScareGate(gate);
        const effects = [];
        for (const name of names) registerScare(name, () => effects.push(name));

        // Keystroke (if any) is at or before the attempt; typing state must not matter.
        if (keystrokeTime !== null) {
          clock = Math.min(keystrokeTime, attemptTime);
          gate.noteKeystroke();
        }
        clock = attemptTime;

        for (const name of names) {
          assert.equal(fireScare(name), false);
        }
        assert.deepEqual(effects, []);
        assert.equal(gate.canFire(), false);
      }
    ),
    { numRuns: 200 }
  );
});

test("Property 8: enabling Calm Mode takes effect immediately", () => {
  fc.assert(
    fc.property(scareNames, (names) => {
      clearScares();
      let calm = false;
      // Fixed clock far from any keystroke, so only Calm Mode can block.
      const gate = createScareGate({ now: () => 1_000_000, isCalmMode: () => calm });
      setScareGate(gate);
      let count = 0;
      for (const name of names) registerScare(name, () => count++);

      assert.equal(fireScare(names[0]), true);
      assert.equal(count, 1);

      calm = true;
      for (const name of names) assert.equal(fireScare(name), false);
      assert.equal(count, 1);
    }),
    { numRuns: 100 }
  );
});
