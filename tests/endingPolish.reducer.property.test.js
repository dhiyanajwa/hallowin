import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { createEndingState, reduceEnding } from "../src/game/ending.js";
// Feature: hallowin-ending-polish, Property 1: The Ending_Reducer is total, saves only on a valid choice, and is inert after destroy
// **Validates: Requirements 5.3, 5.4, 9.5, 9.6, 9.7, 9.8, 11.4, 13.2, 16.1**

const PHASES = [
  "idle", "choice", "aTyping", "aWaitCredits", "aToast", "aTitle", "aContinue",
  "bSignIn", "bScreen", "destroyed",
];
const TIMER_NAMES = ["credits", "titleCard", "titleLine", "unknown", "screen"];

// --- Generators -------------------------------------------------------------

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
  { weight: 4, arbitrary: fc.constantFrom(...TIMER_NAMES) },
  { weight: 1, arbitrary: fc.string({ maxLength: 10 }) },
  { weight: 1, arbitrary: fc.anything() }
);
const malformedEvent = fc.oneof(
  fc.constantFrom(null, undefined, 0, 42, -1, NaN, true, "open", "destroy", "continue", [], {}),
  fc.constantFrom({ type: "__proto__" }, { type: "constructor" }, { type: "toString" }),
  fc.constantFrom({ type: 42 }, { type: null }, { type: "OPEN" }, { type: "Continue" }),
  fc.constantFrom({ type: "choose" }, { type: "timer" }, { type: "timer", name: "__proto__" }),
  fc.string({ maxLength: 10 }),
  fc.double(),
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
  { weight: 3, arbitrary: anyTimerName.map((name) => ({ type: "timer", name })) },
  { weight: 2, arbitrary: fc.constant({ type: "continue" }) },
  { weight: 1, arbitrary: fc.constant({ type: "tryAgain" }) },
  { weight: 1, arbitrary: fc.constant({ type: "destroy" }) },
  { weight: 2, arbitrary: malformedEvent }
);

// A step is either an event from the player or the scheduler firing a pending job.
const action = fc.oneof(
  { weight: 3, arbitrary: endingEvent.map((event) => ({ kind: "event", event })) },
  { weight: 2, arbitrary: fc.nat(20).map((index) => ({ kind: "fire", index })) }
);

// Malformed start states: null, {}, unknown phase, non-boolean reduced, bad choice.
const notBoolean = fc.anything().filter((v) => typeof v !== "boolean");
const notChoice = fc.anything().filter((v) => v !== null && v !== "A" && v !== "B");
const malformedState = fc.oneof(
  fc.constantFrom(null, undefined, {}, [], 0, "idle", true),
  fc.constantFrom(
    { phase: "nope", choice: null, reduced: false },
    { phase: "__proto__", choice: null, reduced: false },
    { phase: "Idle", choice: null, reduced: false },
    { phase: "idle", choice: null },
    { phase: "choice", reduced: false }
  ),
  fc.tuple(fc.constantFrom(...PHASES), notBoolean)
    .map(([phase, reduced]) => ({ phase, choice: null, reduced })),
  fc.tuple(fc.constantFrom(...PHASES), notChoice, fc.boolean())
    .map(([phase, choice, reduced]) => ({ phase, choice, reduced })),
  fc.anything().filter((v) => !isValidState(v))
);

// A valid start: one of the ten phases, reached through the reducer.
const validStart = fc.record({
  phase: fc.constantFrom(...PHASES),
  reduced: fc.boolean(),
  destroyFrom: fc.constantFrom(...PHASES.filter((p) => p !== "destroyed")),
});

const start = fc.oneof(
  { weight: 4, arbitrary: validStart.map((s) => ({ kind: "valid", ...s })) },
  { weight: 1, arbitrary: malformedState.map((value) => ({ kind: "malformed", value })) }
);

// --- Oracle from the Requirement 9.5 table ----------------------------------

function isValidState(s) {
  return (
    s !== null &&
    typeof s === "object" &&
    PHASES.includes(s.phase) &&
    (s.choice === null || s.choice === "A" || s.choice === "B") &&
    typeof s.reduced === "boolean"
  );
}

const isEventObject = (e) => e !== null && typeof e === "object";
const isValidChoose = (e) =>
  isEventObject(e) && e.type === "choose" && (e.choice === "A" || e.choice === "B");

// Next phase for a listed (phase, event) pair, or null for an unlisted pair.
function listedNext(phase, event) {
  if (!isEventObject(event) || phase === "destroyed") return null;
  const t = event.type;
  if (t === "destroy") return "destroyed";
  if (phase === "idle" && t === "open") return "choice";
  if (phase === "choice" && t === "cancel") return "idle";
  if (phase === "choice" && isValidChoose(event)) {
    if (event.choice === "B") return "bSignIn";
    return event.reduced === true ? "aWaitCredits" : "aTyping";
  }
  if (phase === "aTyping" && (t === "typingDone" || t === "messageClosed")) return "aWaitCredits";
  if (t === "timer") {
    const n = event.name;
    if (phase === "aWaitCredits" && n === "credits") return "aToast";
    if (phase === "aToast" && n === "titleCard") return "aTitle";
    if (phase === "aTitle" && n === "titleLine") return "aContinue";
    if (phase === "bSignIn" && n === "unknown") return "bSignIn";
    if (phase === "bSignIn" && n === "screen") return "bScreen";
  }
  if (phase === "aContinue" && t === "continue") return "idle";
  if (phase === "bScreen" && t === "tryAgain") return "idle";
  return null;
}

// --- Simulated Desktop scheduler --------------------------------------------

// `schedule` adds a timer job, a typed message adds a typingDone job,
// `stopTyping` stops typing, `cancelAll` drops every job.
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

// --- Per-step checks --------------------------------------------------------

// Feeds one event, checks every rule of Property 1, returns the effect list.
function feed(run, event) {
  const before = run.state;
  const result = reduceEnding(before, event); // must not throw
  assert.ok(result !== null && typeof result === "object", "result is an object");
  assert.ok(Array.isArray(result.effects), "effects is an array");
  const effects = result.effects;
  const valid = isValidState(before);

  if (!valid) {
    // Malformed state: same state, no effects.
    assert.ok(Object.is(result.state, before), "malformed state returned unchanged");
    assert.deepEqual(effects, []);
    return effects;
  }

  if (run.destroyed) assert.deepEqual(effects, [], "no effects after destroy");

  const next = listedNext(before.phase, event);
  if (next === null) {
    assert.ok(Object.is(result.state, before), "unlisted pair returns the same state");
    assert.deepEqual(effects, [], "unlisted pair returns no effects");
  } else {
    assert.ok(isValidState(result.state), "returned state is valid");
    assert.equal(result.state.phase, next, "next phase follows the table");
    assert.ok(effects.length > 0, "a listed transition has effects");
    if (before.phase === "bSignIn" && next === "bSignIn") {
      assert.equal(result.state, before, "timer unknown keeps the same state object");
    }
  }
  assert.ok(PHASES.includes(result.state.phase), "known phase");

  // save only for a valid choose in choice, once, then one matching reportChoice.
  const saves = effects.filter((e) => e.type === "save");
  if (before.phase === "choice" && isValidChoose(event)) {
    assert.equal(saves.length, 1, "exactly one save per accepted choose");
    assert.equal(saves[0].choice, event.choice);
    const reports = effects.filter((e) => e.type === "reportChoice");
    assert.equal(reports.length, 1, "exactly one reportChoice per accepted choose");
    assert.equal(reports[0].choice, event.choice);
    assert.ok(effects.indexOf(reports[0]) > effects.indexOf(saves[0]), "reportChoice follows save");
  } else {
    assert.equal(saves.length, 0, "save only for choose A or B in phase choice");
  }

  // openChoice only for open in idle: no second dialog while an ending runs.
  const opens = effects.filter((e) => e.type === "openChoice").length;
  if (before.phase === "idle" && isEventObject(event) && event.type === "open") {
    assert.equal(opens, 1);
  } else {
    assert.equal(opens, 0, "openChoice only for open in idle");
  }

  if (!run.destroyed && next === "destroyed") run.destroyed = true;
  if (result.state.phase === "aContinue") run.reachedAContinue = true;
  if (result.state.phase === "bScreen") run.reachedBScreen = true;
  applySchedulerEffects(run.pending, effects);
  run.state = result.state;
  return effects;
}

function fireJob(run, index) {
  if (run.pending.length === 0) return;
  const [job] = run.pending.splice(index % run.pending.length, 1);
  feed(run, job);
}

// Fires the pending job that matches, as the Desktop timer would.
function fireMatching(run, match) {
  const index = run.pending.findIndex(match);
  assert.ok(index >= 0, "setup job is pending");
  fireJob(run, index);
}

const timerJob = (name) => (job) => job.type === "timer" && job.name === name;

// Drives a fresh reducer to `phase` through real events and scheduler jobs.
function reach(run, phase, reduced, destroyFrom) {
  const open = () => feed(run, { type: "open" });
  const choose = (choice, r) => feed(run, { type: "choose", choice, reduced: r });
  const toWaitCredits = () => {
    open();
    choose("A", reduced);
    if (!reduced) fireMatching(run, (job) => job.type === "typingDone");
  };
  switch (phase) {
    case "idle": return;
    case "choice": open(); return;
    case "aTyping": open(); choose("A", false); return;
    case "aWaitCredits": toWaitCredits(); return;
    case "aToast": case "aTitle": case "aContinue":
      toWaitCredits();
      fireMatching(run, timerJob("credits"));
      if (phase === "aToast") return;
      fireMatching(run, timerJob("titleCard"));
      if (phase === "aTitle") return;
      fireMatching(run, timerJob("titleLine"));
      return;
    case "bSignIn": open(); choose("B", reduced); return;
    case "bScreen": open(); choose("B", reduced); fireMatching(run, timerJob("screen")); return;
    case "destroyed":
      reach(run, destroyFrom, reduced, null);
      feed(run, { type: "destroy" });
      return;
  }
}

// --- The property -----------------------------------------------------------

test("Property 1: the Ending_Reducer is total, saves only on a valid choice, and is inert after destroy", () => {
  let runsReachingAContinue = 0;
  let runsReachingBScreen = 0;
  let runsWithEventsAfterDestroy = 0;

  fc.assert(
    fc.property(start, fc.array(action, { minLength: 10, maxLength: 60 }), (begin, actions) => {
      const run = {
        state: begin.kind === "valid" ? createEndingState() : begin.value,
        pending: [],
        destroyed: false,
        reachedAContinue: false,
        reachedBScreen: false,
      };
      if (begin.kind === "valid") {
        reach(run, begin.phase, begin.reduced, begin.destroyFrom);
        assert.equal(run.state.phase, begin.phase, "start phase reached");
        // Coverage counts only what the random actions reach.
        run.reachedAContinue = false;
        run.reachedBScreen = false;
      }

      let eventsAfterDestroy = 0;
      for (const step of actions) {
        if (run.destroyed) eventsAfterDestroy += 1;
        if (step.kind === "event") feed(run, step.event);
        else fireJob(run, step.index);
      }
      // The scheduler eventually runs every pending job.
      for (let guard = 0; run.pending.length > 0 && guard < 100; guard++) fireJob(run, 0);
      assert.equal(run.pending.length, 0, "scheduler drains");

      if (run.destroyed) {
        // Events a live ending would accept still do nothing.
        for (const event of [
          { type: "open" }, { type: "choose", choice: "A", reduced: false },
          { type: "timer", name: "titleLine" }, { type: "continue" }, { type: "destroy" },
        ]) {
          assert.deepEqual(feed(run, event), []);
        }
      }

      if (run.reachedAContinue) runsReachingAContinue += 1;
      if (run.reachedBScreen) runsReachingBScreen += 1;
      if (eventsAfterDestroy > 0) runsWithEventsAfterDestroy += 1;
    }),
    { numRuns: 300 }
  );

  // The generator must reach the interesting paths, not only idle noise.
  assert.ok(runsReachingAContinue > 0, "some runs reach aContinue");
  assert.ok(runsReachingBScreen > 0, "some runs reach bScreen");
  assert.ok(runsWithEventsAfterDestroy > 0, "some runs send events after destroy");
});
