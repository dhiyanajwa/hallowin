import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  TYPING_WINDOW_MS,
  createScareGate,
  setScareGate,
  registerScare,
  fireScare,
  clearScares,
} from '../src/game/scares.js';

beforeEach(() => clearScares());

// Builds a gate with a mutable fake clock and one registered scare.
function setup(calm) {
  const clock = { t: 0 };
  const gate = createScareGate({ now: () => clock.t, isCalmMode: () => calm });
  let fired = 0;
  setScareGate(gate);
  registerScare('boo', () => { fired += 1; });
  return { clock, gate, count: () => fired };
}

// Feature: hallowin-phase1-intro, Property 9: Recent keystrokes suppress every registered scare
// **Validates: Requirements 10.8**
test('Property 9: scares are suppressed within 3000 ms of a keystroke, any Calm Mode value', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 1_000_000 }),
      fc.integer({ min: 0, max: TYPING_WINDOW_MS - 1 }),
      fc.boolean(),
      (t, delta, calm) => {
        clearScares();
        const { clock, gate, count } = setup(calm);
        clock.t = t;
        gate.noteKeystroke();
        clock.t = t + delta;
        assert.equal(fireScare('boo'), false);
        assert.equal(count(), 0);
      },
    ),
    { numRuns: 200 },
  );
});

// **Validates: Requirements 10.8**
test('Property 9: scares fire at or after t + 3000 ms with Calm Mode off and no later keystroke', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 1_000_000 }),
      fc.integer({ min: 0, max: 1_000_000 }),
      (t, extra) => {
        clearScares();
        const { clock, gate, count } = setup(false);
        clock.t = t;
        gate.noteKeystroke();
        clock.t = t + TYPING_WINDOW_MS + extra;
        assert.equal(fireScare('boo'), true);
        assert.equal(count(), 1);
      },
    ),
    { numRuns: 200 },
  );
});

test('boundary: keystroke at t=0 suppresses at 2999 ms and allows at 3000 ms', () => {
  const { clock, gate, count } = setup(false);
  clock.t = 0;
  gate.noteKeystroke();

  clock.t = 2999;
  assert.equal(gate.isTyping(), true);
  assert.equal(fireScare('boo'), false);
  assert.equal(count(), 0);

  clock.t = 3000;
  assert.equal(gate.isTyping(), false);
  assert.equal(fireScare('boo'), true);
  assert.equal(count(), 1);
});

test('boundary: scare at the keystroke instant (now = t) is suppressed', () => {
  const { clock, gate } = setup(false);
  clock.t = 500;
  gate.noteKeystroke();
  assert.equal(gate.canFire(), false);
});

test('with no keystroke and Calm Mode off, a scare fires', () => {
  const { count } = setup(false);
  assert.equal(fireScare('boo'), true);
  assert.equal(count(), 1);
});
