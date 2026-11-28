// Feature: hallowin-phase3-quest-notifications, Property 5: At most one Quest_Toast is visible. For any timeline, the number of shown-but-not-closed toasts is 0 or 1 at every point of the log.
// **Validates: Requirements 4.1, 12.2**
//
// Timelines run through the shared harness (tests/questSim.js) on a fake clock.
// The property is checked two ways:
//   - from the show/close log: never two shows without a close in between,
//     and every close matches the toast that is open;
//   - from the engine state in the trace: visibleId is one id or null, it only
//     becomes a new id through a show, and a show never starts while another
//     toast is still set as visible.
// Both views must agree after every trace entry.
//
// Generators put bursts of enqueuing triggers close together in time, so the
// Quest_Queue often holds several ids while one toast is visible. The test
// asserts that this case is actually reached.

import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { runTimeline, maxVisible } from "./questSim.js";
import { TOAST_VISIBLE_MS } from "../src/game/questEngine.js";

// --- generators ---

// Mostly short gaps so triggers pile up; sometimes long enough for auto-close.
const dtArb = fc.oneof(
  { weight: 5, arbitrary: fc.constant(0) },
  { weight: 6, arbitrary: fc.integer({ min: 1, max: 400 }) },
  { weight: 2, arbitrary: fc.integer({ min: 401, max: 3_000 }) },
  { weight: 1, arbitrary: fc.integer({ min: 3_001, max: 70_000 }) },
);

// Events that append to the Quest_Queue.
const enqueueEventArb = fc.oneof(
  fc.constant({ type: "desktopShown" }),
  fc.constant({ type: "appOpened", appId: "explorer" }),
  fc.constant({ type: "diaryOpenedAfterSolve" }),
);

// Every engine event, enqueuing ones weighted up, unknown ones at a low weight.
const eventArb = fc.oneof(
  { weight: 8, arbitrary: enqueueEventArb },
  {
    weight: 1,
    arbitrary: fc.constantFrom("notes", "recycle").map((appId) => ({ type: "appOpened", appId })),
  },
  { weight: 2, arbitrary: fc.constant({ type: "dialogOpened" }) },
  { weight: 2, arbitrary: fc.constant({ type: "dialogClosed" }) },
  { weight: 1, arbitrary: fc.constant({ type: "wallpaperShown" }) },
  { weight: 1, arbitrary: fc.constant({ type: "wallpaperClosed" }) },
  { weight: 2, arbitrary: fc.boolean().map((hidden) => ({ type: "visibility", hidden })) },
  { weight: 1, arbitrary: fc.constant({ type: "activity" }) },
  { weight: 3, arbitrary: fc.constant({ type: "toastClosed" }) },
  { weight: 2, arbitrary: fc.constant({ type: "tick" }) },
  {
    weight: 1,
    arbitrary: fc.constantFrom({ type: "bogus" }, { type: "appOpened", appId: 42 }, null),
  },
);

// One timeline entry: an event, a keystroke, a progress change, a pause, or a reload.
const entryArb = fc.oneof(
  { weight: 12, arbitrary: fc.record({ dt: dtArb, event: eventArb }) },
  { weight: 2, arbitrary: dtArb.map((dt) => ({ dt, keystroke: true })) },
  {
    weight: 2,
    arbitrary: fc
      .record({ dt: dtArb, done: fc.boolean() })
      .map(({ dt, done }) => ({ dt, progress: { chapter1Complete: done } })),
  },
  { weight: 1, arbitrary: dtArb.map((dt) => ({ dt })) },
  { weight: 1, arbitrary: dtArb.map((dt) => ({ dt, reload: true })) },
);

// A burst: several enqueuing triggers within a few hundred ms, sometimes with
// the Chapter 1 flip inside, so learn-print, diary-unlocked and messages-db
// can all wait behind one visible toast.
const burstArb = fc
  .array(
    fc.oneof(
      { weight: 5, arbitrary: enqueueEventArb.map((event) => ({ event })) },
      { weight: 1, arbitrary: fc.constant({ progress: { chapter1Complete: true } }) },
    ),
    { minLength: 2, maxLength: 6 },
  )
  .chain((parts) =>
    fc
      .array(fc.integer({ min: 0, max: 300 }), { minLength: parts.length, maxLength: parts.length })
      .map((dts) => parts.map((part, i) => ({ ...part, dt: dts[i] }))),
  );

// Timelines mix single entries and bursts.
const timelineArb = fc
  .array(
    fc.oneof(
      { weight: 3, arbitrary: entryArb.map((entry) => [entry]) },
      { weight: 2, arbitrary: burstArb },
    ),
    { minLength: 1, maxLength: 25 },
  )
  .map((chunks) => chunks.flat());

// Auto-dismiss on or off, at the real delay or a short one.
const caseArb = fc.record({
  startComplete: fc.oneof(
    { weight: 3, arbitrary: fc.constant(false) },
    { weight: 1, arbitrary: fc.constant(true) },
  ),
  autoClose: fc.oneof(
    { weight: 4, arbitrary: fc.constant(true) },
    { weight: 1, arbitrary: fc.constant(false) },
  ),
  toastVisibleMs: fc.constantFrom(TOAST_VISIBLE_MS, TOAST_VISIBLE_MS, 0, 50, 1_000),
  timeline: timelineArb,
  tail: fc.boolean(),
});

// --- checking ---

// Log view: open count stays 0 or 1, and closes match the open toast.
// Returns the open id after each seq, for the cross-check with the trace.
function checkLog(log) {
  assert.ok(maxVisible(log) <= 1, `maxVisible is ${maxVisible(log)}`);
  let openId = null;
  const openAfter = new Map();
  for (const entry of log) {
    if (entry.type === "show") {
      assert.equal(openId, null, `show ${entry.id} at t=${entry.t} while ${openId} is still open`);
      openId = entry.id;
    } else {
      assert.equal(entry.type, "close", `unknown log entry ${JSON.stringify(entry)}`);
      assert.equal(entry.id, openId, `close ${entry.id} at t=${entry.t} but open is ${openId}`);
      openId = null;
    }
    openAfter.set(entry.seq, openId);
  }
  return openAfter;
}

// Trace view: visibleId is a single value, changes to a new id only through
// a show, and a show never starts while another toast is set as visible.
function checkTrace(trace) {
  let prevVisible = null;
  trace.forEach((entry, seq) => {
    const visible = entry.state.visibleId;
    assert.ok(visible === null || typeof visible === "string", `seq ${seq}: visibleId ${JSON.stringify(visible)}`);
    if (entry.kind === "install" || entry.kind === "reload") {
      assert.equal(visible, null, `seq ${seq}: fresh engine has visibleId ${visible}`);
    }
    if (entry.showId !== null) {
      const closedFirst = prevVisible !== null && entry.closedId === prevVisible;
      assert.ok(
        prevVisible === null || closedFirst,
        `seq ${seq} t=${entry.t}: show ${entry.showId} while ${prevVisible} is visible`,
      );
      assert.equal(visible, entry.showId, `seq ${seq}: visibleId ${visible} after show ${entry.showId}`);
    } else if (visible !== null) {
      assert.equal(visible, prevVisible, `seq ${seq}: visibleId became ${visible} without a show`);
    }
    prevVisible = visible;
  });
}

// Both views agree: after every trace entry, the log's open toast is the state's visibleId.
function checkAgree(trace, openAfter) {
  let openId = null;
  trace.forEach((entry, seq) => {
    if (openAfter.has(seq)) openId = openAfter.get(seq);
    assert.equal(openId, entry.state.visibleId, `seq ${seq}: log open ${openId}, state ${entry.state.visibleId}`);
  });
}

function checkSingle(result) {
  const openAfter = checkLog(result.log);
  checkTrace(result.trace);
  checkAgree(result.trace, openAfter);
}

// Largest queue length seen while a toast was visible.
function maxQueuedWhileVisible(trace) {
  let max = 0;
  for (const entry of trace) {
    if (entry.state.visibleId !== null) max = Math.max(max, entry.state.queue.length);
  }
  return max;
}

// --- tests ---

test("Property 5: at most one Quest_Toast is visible", (t) => {
  const seen = { runs: 0, queuedTwoWhileVisible: 0, severalShows: 0, closeThenShow: 0 };

  fc.assert(
    fc.property(caseArb, ({ startComplete, autoClose, toastVisibleMs, timeline, tail }) => {
      const entries = tail ? [...timeline, { dt: 100_000 }] : timeline;
      const result = runTimeline(entries, {
        progress: { chapter1Complete: startComplete },
        autoClose,
        toastVisibleMs,
      });
      checkSingle(result);

      seen.runs += 1;
      if (maxQueuedWhileVisible(result.trace) >= 2) seen.queuedTwoWhileVisible += 1;
      if (result.log.filter((e) => e.type === "show").length >= 2) seen.severalShows += 1;
      if (result.log.some((e, i) => e.type === "show" && i > 0 && result.log[i - 1].type === "close")) {
        seen.closeThenShow += 1;
      }
    }),
    { numRuns: 300 },
  );

  // The generator must exercise the property, not pass on empty runs.
  t.diagnostic(JSON.stringify(seen));
  assert.ok(seen.queuedTwoWhileVisible >= 30, `only ${seen.queuedTwoWhileVisible} runs had 2+ queued while visible`);
  assert.ok(seen.severalShows >= 30, `only ${seen.severalShows} runs showed 2+ toasts`);
});

test("example: a burst waits behind the visible toast and shows one at a time", () => {
  const result = runTimeline([
    { event: { type: "desktopShown" } }, // find-diary shows at once
    { dt: 10, event: { type: "appOpened", appId: "explorer" } }, // learn-print waits
    { dt: 10, event: { type: "diaryOpenedAfterSolve" } }, // diary-unlocked waits
    { dt: 100_000 },
  ]);
  checkSingle(result);
  assert.equal(maxQueuedWhileVisible(result.trace), 2);
  assert.deepEqual(
    result.log.map((e) => `${e.type}:${e.id}`),
    [
      "show:find-diary",
      "close:find-diary",
      "show:learn-print",
      "close:learn-print",
      "show:diary-unlocked",
      "close:diary-unlocked",
      "show:find-diary-reminder", // after a full Idle_Period with nothing visible
      "close:find-diary-reminder",
    ],
  );
});
