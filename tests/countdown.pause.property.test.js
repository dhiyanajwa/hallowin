import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import {
  COUNTDOWN_MS,
  createCountdown,
  reduceCountdown,
  formatCountdown,
} from "../src/game/countdown.js";

// Feature: hallowin-chapters-4-6-ending, Property 4: The Countdown never runs while paused, whatever Reduced_Motion says
// **Validates: Requirements 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.17**

const DISPLAY = /^(0\d|10):[0-5]\d$/;
const FLAG_FIELD = { dialog: "open", hidden: "hidden", calm: "on", reducedMotion: "on" };
const isTime = (v) => typeof v === "number" && Number.isFinite(v);

// Malformed events, built from the current clock so some carry a valid `now`.
const MALFORMED = [
  () => null,
  () => 42,
  () => "tick",
  () => [],
  (t) => ({ now: t }),
  (t) => ({ type: "boom", now: t }),
  (t) => ({ type: "dialog", open: "yes", now: t }),
  (t) => ({ type: "calm", now: t }),
  (t) => ({ type: "hidden", open: true, now: t }),
  (t) => ({ type: "reducedMotion", on: 1, now: t }),
  (t) => ({ type: "toString", now: t }),
];

// Time steps: small, medium, and large so many timelines reach 0.
const dtArb = fc.oneof(
  { weight: 1, arbitrary: fc.constant(0) },
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 2_000 }) },
  { weight: 1, arbitrary: fc.double({ min: 0, max: 5_000, noNaN: true }) },
  { weight: 2, arbitrary: fc.integer({ min: 2_000, max: 60_000 }) },
  { weight: 2, arbitrary: fc.integer({ min: 60_000, max: 300_000 }) },
);

// Pause flags lean toward false so the Countdown runs often enough to reach 0.
const mostlyFalse = fc.oneof({ weight: 3, arbitrary: fc.constant(false) }, { weight: 1, arbitrary: fc.constant(true) });

const eventStep = fc.record({
  kind: fc.constant("event"),
  type: fc.constantFrom("tick", "tick", "tick", "dialog", "hidden", "calm", "reducedMotion"),
  value: mostlyFalse,
  dt: dtArb,
  timeMode: fc.constantFrom(...Array(12).fill("forward"), "backward", "nonFinite"),
  back: fc.integer({ min: 1, max: 100_000 }),
  bad: fc.constantFrom(NaN, Infinity, -Infinity, undefined, null, "1000"),
});

const malformedStep = fc.record({
  kind: fc.constant("malformed"),
  which: fc.integer({ min: 0, max: MALFORMED.length - 1 }),
  dt: dtArb,
});

const timelineArb = fc.record({
  start: fc.record({
    now: fc.oneof(
      { weight: 6, arbitrary: fc.integer({ min: 0, max: 2_000_000_000_000 }) },
      { weight: 1, arbitrary: fc.constantFrom(undefined, NaN, Infinity) },
    ),
    dialog: mostlyFalse,
    hidden: mostlyFalse,
    calm: mostlyFalse,
    reducedMotion: fc.boolean(),
  }),
  steps: fc.array(
    fc.oneof({ weight: 12, arbitrary: eventStep }, { weight: 1, arbitrary: malformedStep }),
    { minLength: 1, maxLength: 40, size: "max" },
  ),
  // When set, the timeline ends by resuming and waiting 10 minutes, so it reaches 0.
  finish: fc.boolean(),
  tail: fc.array(eventStep, { maxLength: 4 }),
});

// Ordinary forward events that clear every pause and then let 10:00 pass.
const forward = (type, value, dt) => ({ kind: "event", type, value, dt, timeMode: "forward", back: 1, bad: NaN });
const FINISH_STEPS = [
  forward("dialog", false, 0),
  forward("hidden", false, 0),
  forward("calm", false, 0),
  forward("tick", false, COUNTDOWN_MS),
];

// Full step list for one timeline; the tail adds events after the end.
function allSteps({ steps, finish, tail }) {
  return finish ? [...steps, ...FINISH_STEPS, ...tail] : steps;
}

// Build the event for one step; the clock `t` only moves forward.
function buildEvent(step, t) {
  if (step.kind === "malformed") return MALFORMED[step.which](t);
  let now = t;
  if (step.timeMode === "backward") now = t - step.back;
  if (step.timeMode === "nonFinite") now = step.bad;
  const event = { type: step.type, now };
  if (step.type !== "tick") event[FLAG_FIELD[step.type]] = step.value;
  return event;
}

// --- coverage counters (summed over all runs, checked after fc.assert) ---

const coverage = {
  runsReachedZero: 0, // runs where remainingMs reached 0
  endedReported: 0, // events with ended === true
  pausedForward: 0, // forward time passed while paused (must not count)
  runningReducedMotion: 0, // time counted while reducedMotion was on
  runningPlain: 0, // time counted while reducedMotion was off
  clampedToZero: 0, // elapsed time larger than remainingMs
  stepsAfterZero: 0, // events after reaching 0
  backwardNow: 0,
  nonFiniteNow: 0,
  malformed: 0,
};

let runs = 0;

test("the Countdown never runs while paused, whatever Reduced_Motion says", (t) => {
  fc.assert(
    fc.property(timelineArb, (timeline) => {
      const { start } = timeline;
      const steps = allSteps(timeline);
      runs += 1;
      let state;
      assert.doesNotThrow(() => {
        state = createCountdown(start);
      });
      assert.equal(state.remainingMs, COUNTDOWN_MS);

      // Reference model, kept from the events alone.
      const model = {
        lastAt: isTime(start.now) ? start.now : null,
        dialog: start.dialog,
        hidden: start.hidden,
        calm: start.calm,
        reducedMotion: start.reducedMotion,
      };
      let clock = isTime(start.now) ? start.now : 0;
      let endedCount = 0;
      let reachedZero = false;

      for (const step of steps) {
        clock += step.dt;
        const event = buildEvent(step, clock);
        const before = state.remainingMs;

        let result;
        assert.doesNotThrow(() => {
          result = reduceCountdown(state, event);
        });
        const after = result.state.remainingMs;
        const where = `event ${JSON.stringify(event)} from remainingMs=${before}`;

        if (step.kind === "malformed") {
          coverage.malformed += 1;
          assert.equal(result.state, state, `malformed event changed state: ${where}`);
          assert.equal(result.ended, false, `malformed event ended: ${where}`);
        } else {
          const now = event.now;
          const paused = model.dialog || model.hidden || model.calm;
          let expected = before;
          if (isTime(now) && model.lastAt !== null && now > model.lastAt) {
            const elapsed = now - model.lastAt;
            if (paused) {
              coverage.pausedForward += 1;
            } else if (before > 0) {
              expected = before - Math.min(before, elapsed);
              if (model.reducedMotion) coverage.runningReducedMotion += 1;
              else coverage.runningPlain += 1;
              if (elapsed >= before) coverage.clampedToZero += 1;
            }
          }
          if (step.timeMode === "backward") coverage.backwardNow += 1;
          if (step.timeMode === "nonFinite") coverage.nonFiniteNow += 1;
          if (paused) assert.equal(after, before, `changed while paused: ${where}`);
          assert.equal(after, expected, `wrong remainingMs: ${where}`);

          // Advance the model.
          if (isTime(now)) model.lastAt = model.lastAt === null ? now : Math.max(model.lastAt, now);
          if (step.type !== "tick") model[step.type] = step.value;
          assert.equal(result.state.dialog, model.dialog);
          assert.equal(result.state.hidden, model.hidden);
          assert.equal(result.state.calm, model.calm);
          assert.equal(result.state.reducedMotion, model.reducedMotion);
        }

        assert.ok(after >= 0 && after <= COUNTDOWN_MS, `out of range: ${after} after ${where}`);

        // ended is true exactly on the event where remainingMs first becomes 0.
        if (reachedZero) coverage.stepsAfterZero += 1;
        const firstZero = !reachedZero && before > 0 && after === 0;
        assert.equal(result.ended, firstZero, `ended=${result.ended}: ${where}`);
        if (result.ended) endedCount += 1;
        if (after === 0) reachedZero = true;

        const text = formatCountdown(after);
        assert.match(text, DISPLAY, `bad display "${text}" for ${after}`);
        assert.equal(text === "00:00", after === 0, `"${text}" for remainingMs=${after}`);

        state = result.state;
      }

      assert.ok(endedCount <= 1, `ended reported ${endedCount} times`);
      coverage.endedReported += endedCount;
      if (reachedZero) coverage.runsReachedZero += 1;
    }),
    { numRuns: 300 },
  );

  // Every check must have been exercised, and a good share of runs reach 0.
  t.diagnostic(`coverage ${JSON.stringify(coverage)} over ${runs} runs`);
  for (const [name, count] of Object.entries(coverage)) {
    assert.ok(count > 0, `coverage: ${name} was never exercised`);
  }
  assert.ok(
    coverage.runsReachedZero >= runs * 0.3,
    `coverage: only ${coverage.runsReachedZero} of ${runs} runs reached 0`,
  );
});
