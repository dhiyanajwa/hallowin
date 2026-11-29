import { test } from "node:test";
import assert from "node:assert/strict";
import {
  COUNTDOWN_MS,
  createCountdown,
  reduceCountdown,
  isCountdownRunning,
  formatCountdown,
  countdownLabel,
} from "../src/game/countdown.js";

// Apply a list of events in order and collect every `ended` value.
function run(state, events) {
  const ended = [];
  for (const event of events) {
    const out = reduceCountdown(state, event);
    state = out.state;
    ended.push(out.ended);
  }
  return { state, ended };
}

test("createCountdown starts at 600000 ms (10:00) and running", () => {
  const s = createCountdown({ now: 0 });
  assert.equal(COUNTDOWN_MS, 600000);
  assert.equal(s.remainingMs, 600000);
  assert.equal(formatCountdown(s.remainingMs), "10:00");
  assert.equal(isCountdownRunning(s), true);
});

test("formatCountdown rounds up to whole seconds", () => {
  assert.equal(formatCountdown(600000), "10:00");
  assert.equal(formatCountdown(599001), "10:00");
  assert.equal(formatCountdown(599000), "09:59");
  assert.equal(formatCountdown(1000), "00:01");
  assert.equal(formatCountdown(1), "00:01");
  assert.equal(formatCountdown(0), "00:00");
});

test("formatCountdown clamps out-of-range and invalid values", () => {
  assert.equal(formatCountdown(-1), "00:00");
  assert.equal(formatCountdown(-600000), "00:00");
  assert.equal(formatCountdown(600001), "10:00");
  assert.equal(formatCountdown(Infinity), "10:00");
  assert.equal(formatCountdown(-Infinity), "00:00");
  assert.equal(formatCountdown(NaN), "00:00");
  assert.equal(formatCountdown(undefined), "00:00");
  assert.equal(formatCountdown(null), "00:00");
  assert.equal(formatCountdown("5000"), "00:00");
  for (const v of [-1, 600001, NaN, Infinity, "x", null]) {
    assert.match(formatCountdown(v), /^\d{2}:\d{2}$/);
  }
});

test("countdownLabel contains the MM:SS text", () => {
  assert.ok(countdownLabel(600000).includes("10:00"));
  assert.ok(countdownLabel(599000).includes("09:59"));
  assert.ok(countdownLabel(0).includes("00:00"));
});

test("running Countdown decreases by elapsed time", () => {
  const { state, ended } = run(createCountdown({ now: 1000 }), [
    { type: "tick", now: 1250 },
    { type: "tick", now: 2000 },
    { type: "tick", now: 61000 },
  ]);
  assert.equal(state.remainingMs, 600000 - 60000);
  assert.equal(formatCountdown(state.remainingMs), "09:00");
  assert.deepEqual(ended, [false, false, false]);
});

test("no change while a dialog is open", () => {
  const { state } = run(createCountdown({ now: 0 }), [
    { type: "tick", now: 5000 },
    { type: "dialog", open: true, now: 10000 },
    { type: "tick", now: 50000 },
    { type: "tick", now: 90000 },
  ]);
  assert.equal(state.remainingMs, 600000 - 10000);
  assert.equal(isCountdownRunning(state), false);

  // Closing the dialog resumes counting from the close time.
  const { state: after } = run(state, [
    { type: "dialog", open: false, now: 100000 },
    { type: "tick", now: 103000 },
  ]);
  assert.equal(after.remainingMs, 600000 - 13000);
});

test("no change while Calm_Mode is on", () => {
  const { state } = run(createCountdown({ now: 0 }), [
    { type: "calm", on: true, now: 2000 },
    { type: "tick", now: 300000 },
  ]);
  assert.equal(state.remainingMs, 598000);
  assert.equal(formatCountdown(state.remainingMs), "09:58");
  const { state: after } = run(state, [
    { type: "calm", on: false, now: 400000 },
    { type: "tick", now: 401000 },
  ]);
  assert.equal(after.remainingMs, 597000);
});

test("created while dialog, hidden, or calm, it does not count", () => {
  for (const flag of ["dialog", "hidden", "calm"]) {
    const s = createCountdown({ now: 0, [flag]: true });
    const { state } = run(s, [{ type: "tick", now: 120000 }]);
    assert.equal(state.remainingMs, 600000, flag);
  }
});

test("no change while hidden, and hidden time is not counted later", () => {
  const { state } = run(createCountdown({ now: 0 }), [
    { type: "tick", now: 3000 },
    { type: "hidden", hidden: true, now: 4000 },
    { type: "tick", now: 200000 },
  ]);
  assert.equal(state.remainingMs, 596000);

  // Page becomes visible after a long hidden gap; only time after that counts.
  const { state: after } = run(state, [
    { type: "hidden", hidden: false, now: 500000 },
    { type: "tick", now: 502000 },
  ]);
  assert.equal(after.remainingMs, 594000);
});

test("reducedMotion on keeps the normal rate", () => {
  const plain = run(createCountdown({ now: 0 }), [
    { type: "tick", now: 1000 },
    { type: "tick", now: 30000 },
  ]).state;
  const reduced = run(createCountdown({ now: 0 }), [
    { type: "reducedMotion", on: true, now: 1000 },
    { type: "tick", now: 30000 },
  ]).state;
  assert.equal(reduced.reducedMotion, true);
  assert.equal(isCountdownRunning(reduced), true);
  assert.equal(reduced.remainingMs, plain.remainingMs);
  assert.equal(reduced.remainingMs, 570000);

  const fromStart = run(createCountdown({ now: 0, reducedMotion: true }), [
    { type: "tick", now: 30000 },
  ]).state;
  assert.equal(fromStart.remainingMs, 570000);
});

test("one ended at zero, none after", () => {
  const { state, ended } = run(createCountdown({ now: 0 }), [
    { type: "tick", now: 599000 },
    { type: "tick", now: 600000 },
    { type: "tick", now: 601000 },
    { type: "tick", now: 900000 },
    { type: "dialog", open: true, now: 901000 },
    { type: "dialog", open: false, now: 902000 },
  ]);
  assert.deepEqual(ended, [false, true, false, false, false, false]);
  assert.equal(state.remainingMs, 0);
  assert.equal(formatCountdown(state.remainingMs), "00:00");
  assert.equal(isCountdownRunning(state), false);
});

test("an overshooting tick stops at 0 with one ended", () => {
  const { state, ended } = run(createCountdown({ now: 0 }), [
    { type: "tick", now: 10_000_000 },
    { type: "tick", now: 20_000_000 },
  ]);
  assert.equal(state.remainingMs, 0);
  assert.deepEqual(ended, [true, false]);
});

test("ended fires when zero is reached by a pause event", () => {
  const { state, ended } = run(createCountdown({ now: 0 }), [
    { type: "dialog", open: true, now: 600000 },
    { type: "dialog", open: false, now: 700000 },
  ]);
  assert.equal(state.remainingMs, 0);
  assert.deepEqual(ended, [true, false]);
});

test("backward or invalid times and malformed events do not throw or count", () => {
  let s = createCountdown({ now: 10000 });
  const bad = [
    { type: "tick", now: 5000 },
    { type: "tick", now: NaN },
    { type: "tick" },
    { type: "dialog", now: 20000 },
    { type: "nope", now: 30000 },
    null,
    undefined,
    42,
  ];
  for (const event of bad) {
    const out = reduceCountdown(s, event);
    assert.equal(out.ended, false);
    s = out.state;
  }
  assert.equal(s.remainingMs, 600000);
  for (const badState of [null, undefined, {}, 42, { remainingMs: -5 }]) {
    assert.doesNotThrow(() => reduceCountdown(badState, { type: "tick", now: 1 }));
    assert.equal(reduceCountdown(badState, { type: "tick", now: 1 }).ended, false);
  }
});

test("reduceCountdown does not mutate the input state", () => {
  const s = createCountdown({ now: 0 });
  const copy = { ...s };
  reduceCountdown(s, { type: "tick", now: 5000 });
  reduceCountdown(s, { type: "calm", on: true, now: 6000 });
  assert.deepEqual(s, copy);
});
