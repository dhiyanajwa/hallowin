import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { createEndingState, reduceEnding } from "../src/game/ending.js";
// Feature: hallowin-chapters-4-6-ending, Property 13: An ending saves once per choice and does nothing after destroy
// **Validates: Requirements 12.4, 12.5, 12.6, 12.8, 12.10, 13.8, 13.9, 14.9**

// Any value, with the real choices and flags mixed in often.
const anyChoice = fc.oneof(
  { weight: 4, arbitrary: fc.constantFrom("A", "B") },
  { weight: 1, arbitrary: fc.constantFrom("a", "C", "", " A", null, undefined, 0, "__proto__") },
  { weight: 1, arbitrary: fc.anything() }
);
const anyReduced = fc.oneof(
  { weight: 4, arbitrary: fc.boolean() },
  { weight: 1, arbitrary: fc.anything() }
);
const anyTimerName = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom("credits", "screen") },
  { weight: 1, arbitrary: fc.string({ maxLength: 8 }) },
  { weight: 1, arbitrary: fc.anything() }
);
const malformedEvent = fc.oneof(
  fc.constantFrom(null, undefined, 42, "open", "destroy", true, [], {}),
  fc.constantFrom({ type: 42 }, { type: "choose" }, { type: "timer" }, { type: "__proto__" }),
  fc.constantFrom({ type: "OPEN" }, { type: "constructor" }, { type: null }),
  fc.anything()
);

const endingEvent = fc.oneof(
  { weight: 4, arbitrary: fc.constant({ type: "open" }) },
  { weight: 1, arbitrary: fc.constant({ type: "cancel" }) },
  {
    weight: 4,
    arbitrary: fc
      .tuple(anyChoice, anyReduced)
      .map(([choice, reduced]) => ({ type: "choose", choice, reduced })),
  },
  { weight: 2, arbitrary: fc.constant({ type: "typingDone" }) },
  { weight: 2, arbitrary: fc.constant({ type: "messageClosed" }) },
  { weight: 2, arbitrary: anyTimerName.map((name) => ({ type: "timer", name })) },
  { weight: 1, arbitrary: fc.constant({ type: "tryAgain" }) },
  { weight: 1, arbitrary: fc.constant({ type: "destroy" }) },
  { weight: 1, arbitrary: malformedEvent }
);

// A step is either an event from the player or the scheduler firing a pending job.
const action = fc.oneof(
  { weight: 3, arbitrary: endingEvent.map((event) => ({ kind: "event", event })) },
  { weight: 2, arbitrary: fc.nat(20).map((index) => ({ kind: "fire", index })) }
);

// Simulated Desktop scheduler: `schedule` adds a timer job, a typed message adds a
// typingDone job, `stopTyping` stops typing, `cancelAll` drops every job.
function applySchedulerEffects(pending, effects) {
  for (const effect of effects) {
    if (effect.type === "schedule") pending.push({ type: "timer", name: effect.name });
    if (effect.type === "openMessage" && effect.instant === false) {
      pending.push({ type: "typingDone" });
    }
    if (effect.type === "stopTyping") {
      for (let i = pending.length - 1; i >= 0; i--) {
        if (pending[i].type === "typingDone") pending.splice(i, 1);
      }
    }
    if (effect.type === "cancelAll") pending.length = 0;
  }
}

const isValidChoose = (event) =>
  event !== null &&
  typeof event === "object" &&
  event.type === "choose" &&
  (event.choice === "A" || event.choice === "B");

// Feeds one event and checks the per-step rules. Returns the effect list.
function feed(run, event) {
  const before = run.state;
  const result = reduceEnding(before, event); // must not throw
  assert.ok(result && typeof result === "object");
  assert.ok(Array.isArray(result.effects));
  const effects = result.effects;

  if (run.destroyed) assert.deepEqual(effects, [], "no effects after destroy");

  const saves = effects.filter((e) => e.type === "save");
  const isCancel = event !== null && typeof event === "object" && event.type === "cancel";
  if (isCancel) assert.equal(saves.length, 0, "cancel never saves");

  if (!run.destroyed && before.phase === "choice" && isValidChoose(event)) {
    assert.equal(saves.length, 1, "exactly one save per accepted choose");
    assert.equal(saves[0].choice, event.choice);
    const saveAt = effects.indexOf(saves[0]);
    const reports = effects.filter((e) => e.type === "reportChoice");
    assert.equal(reports.length, 1, "exactly one reportChoice per accepted choose");
    assert.equal(reports[0].choice, event.choice);
    assert.ok(effects.indexOf(reports[0]) > saveAt, "reportChoice follows save");
    if (event.choice === "A") run.awaitingCredits += 1;
  } else {
    assert.equal(saves.length, 0, "save only for choose A or B in phase choice");
  }

  if (!run.destroyed && before.phase === "aTyping" && event && event.type === "messageClosed") {
    run.closedEarly = true;
  }

  for (const effect of effects) {
    if (effect.type !== "openCredits") continue;
    assert.equal(run.awaitingCredits, 1, "openCredits only for a pending Ending_A");
    run.awaitingCredits -= 1;
    run.creditsOpened += 1;
    if (run.closedEarly) run.creditsAfterEarlyClose = true;
    run.closedEarly = false;
  }

  if (event !== null && typeof event === "object" && event.type === "destroy") {
    run.destroyed = true;
  }
  applySchedulerEffects(run.pending, effects);
  run.state = result.state;
  return effects;
}

function fireJob(run, index) {
  if (run.pending.length === 0) return;
  const [job] = run.pending.splice(index % run.pending.length, 1);
  feed(run, job);
}

test("Property 13: an ending saves once per choice and does nothing after destroy", () => {
  let runsWithCredits = 0;
  let runsWithEarlyClose = 0;
  let runsWithDestroyThenEvents = 0;

  fc.assert(
    fc.property(fc.array(action, { minLength: 20, maxLength: 60 }), (actions) => {
      const run = {
        state: createEndingState(),
        pending: [],
        destroyed: false,
        awaitingCredits: 0,
        creditsOpened: 0,
        closedEarly: false,
        creditsAfterEarlyClose: false,
      };
      let eventsAfterDestroy = 0;

      for (const step of actions) {
        if (run.destroyed) eventsAfterDestroy += 1;
        if (step.kind === "event") feed(run, step.event);
        else fireJob(run, step.index);
      }
      // The scheduler eventually runs every pending job.
      for (let guard = 0; run.pending.length > 0 && guard < 100; guard++) fireJob(run, 0);
      assert.equal(run.pending.length, 0, "scheduler drains");

      if (!run.destroyed) {
        assert.equal(run.awaitingCredits, 0, "every accepted Ending_A opened its credits");
      } else {
        assert.ok(run.awaitingCredits <= 1);
        // A destroyed ending ignores the same events a fresh one would accept.
        for (const event of [{ type: "open" }, { type: "choose", choice: "A", reduced: false },
          { type: "timer", name: "credits" }, { type: "destroy" }]) {
          assert.deepEqual(feed(run, event), []);
        }
      }

      if (run.creditsOpened > 0) runsWithCredits += 1;
      if (run.creditsAfterEarlyClose) runsWithEarlyClose += 1;
      if (eventsAfterDestroy > 0) runsWithDestroyThenEvents += 1;
    }),
    { numRuns: 300 }
  );

  // The generator must reach the interesting paths, not only idle noise.
  assert.ok(runsWithCredits > 0, "some runs open the credits");
  assert.ok(runsWithEarlyClose > 0, "some runs close the message before typing ends");
  assert.ok(runsWithDestroyThenEvents > 0, "some runs send events after destroy");
});
