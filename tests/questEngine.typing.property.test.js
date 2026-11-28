import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { TYPING_WINDOW_MS } from "../src/game/scares.js";
import { runTimeline } from "./questSim.js";

// Feature: hallowin-phase3-quest-notifications, Property 3: For any timeline of keystrokes (fed to a real createScareGate on the fake clock) and show attempts, no Quest_Toast starts showing at a time t with t - lastKeystroke < TYPING_WINDOW_MS.
// **Validates: Requirements 5.1, 12.2**

// Engine events. Quest triggers get the most weight; holds, closes and
// unknown events are mixed in at a lower weight.
const eventArb = fc.oneof(
  { weight: 4, arbitrary: fc.constant({ type: "desktopShown" }) },
  { weight: 4, arbitrary: fc.constant({ type: "appOpened", appId: "explorer" }) },
  { weight: 1, arbitrary: fc.constantFrom({ type: "appOpened", appId: "notes" }, { type: "appOpened", appId: "recycle" }) },
  { weight: 3, arbitrary: fc.constant({ type: "diaryOpenedAfterSolve" }) },
  { weight: 1, arbitrary: fc.constantFrom({ type: "dialogOpened" }, { type: "dialogClosed" }) },
  { weight: 1, arbitrary: fc.constantFrom({ type: "wallpaperShown" }, { type: "wallpaperClosed" }) },
  { weight: 1, arbitrary: fc.constantFrom({ type: "visibility", hidden: true }, { type: "visibility", hidden: false }) },
  { weight: 1, arbitrary: fc.constant({ type: "toastClosed" }) },
  { weight: 1, arbitrary: fc.constantFrom({ type: "mystery" }, null, { type: "appOpened" }) },
);

// A burst of keystrokes, each a short gap after the previous one.
const burstArb = fc.array(fc.integer({ min: 0, max: 1500 }), { maxLength: 6 });

// Mostly short pauses (typing often stops for less than a window), some long
// ones so idle reminders and auto-dismiss timers also run.
const gapArb = fc.oneof(
  { weight: 4, arbitrary: fc.integer({ min: 0, max: 12_000 }) },
  { weight: 1, arbitrary: fc.integer({ min: 12_000, max: 70_000 }) },
);

// One segment: keystrokes, a quest event shortly after the last one (inside
// or just outside the Typing_Window), more keystrokes, then a pause.
const segmentArb = fc.record({
  before: burstArb,
  lead: fc.integer({ min: 0, max: TYPING_WINDOW_MS + 500 }),
  event: eventArb,
  after: burstArb,
  gap: gapArb,
  calm: fc.option(fc.boolean(), { freq: 5 }),
});

// chapter1Complete flips on in about 1 in 6 segments, so messages-db can fire.
const segmentWithProgressArb = fc.tuple(segmentArb, fc.integer({ min: 0, max: 5 })).map(
  ([seg, roll]) => ({ ...seg, complete: roll === 0 }),
);

// Turns segments into a questSim timeline.
function toTimeline(segments) {
  const timeline = [];
  for (const seg of segments) {
    for (const dt of seg.before) timeline.push({ dt, keystroke: true });
    const entry = { dt: seg.lead, event: seg.event };
    if (seg.complete) entry.progress = { chapter1Complete: true };
    if (seg.calm !== null) entry.calm = seg.calm;
    timeline.push(entry);
    for (const dt of seg.after) timeline.push({ dt, keystroke: true });
    timeline.push({ dt: seg.gap });
  }
  // Let pending shows, closes and reminders happen.
  timeline.push({ dt: 20_000 });
  return timeline;
}

// Keystrokes at or before the show (by seq) whose Typing_Window covers time t.
function coveringKeystrokes(result, show) {
  return result.keystrokes.filter(
    (k) => k.seq <= show.seq && k.t <= show.t && show.t < k.t + TYPING_WINDOW_MS,
  );
}

// True when an id was enqueued while typing held and later shown.
function heldThenShown(result) {
  return result.enqueues.some((enq) => {
    if (!result.trace[enq.seq] || result.trace[enq.seq].typing !== true) return false;
    return result.log.some((e) => e.type === "show" && e.id === enq.id && e.seq > enq.seq);
  });
}

test("Property 3: no Quest_Toast starts inside the Typing_Window", () => {
  let runs = 0;
  let runsHeldThenShown = 0;
  let totalShows = 0;

  fc.assert(
    fc.property(fc.array(segmentWithProgressArb, { minLength: 1, maxLength: 12 }), (segments) => {
      const result = runTimeline(toTimeline(segments));
      runs += 1;
      const shows = result.log.filter((e) => e.type === "show");
      totalShows += shows.length;
      if (heldThenShown(result)) runsHeldThenShown += 1;

      for (const show of shows) {
        const covering = coveringKeystrokes(result, show);
        assert.equal(
          covering.length,
          0,
          `show of ${show.id} at t=${show.t} (seq ${show.seq}) is inside the Typing_Window ` +
            `of keystroke(s) ${JSON.stringify(covering)}`,
        );
      }
    }),
    { numRuns: 300 },
  );

  // The property must be exercised: toasts do show, and some were queued
  // while typing and shown after typing stopped.
  assert.ok(runs >= 300, `expected at least 300 runs, got ${runs}`);
  assert.ok(totalShows > 0, "no run showed any toast");
  assert.ok(runsHeldThenShown > 0, "no run showed a toast that was queued while typing");
});
