// Feature: hallowin-phase3-quest-notifications, Property 2: Shown order equals queue order minus drops. For any sequence of enqueuing events, relevance changes and closes, the sequence of shown ids equals the sequence of enqueued ids in insertion order, with the ids dropped at show time removed. A dropped id never appears in shownIds.
// **Validates: Requirements 3.1, 3.2, 4.2, 12.2**
//
// Timelines run through the shared harness (tests/questSim.js) on a fake clock.
// Progress only flips chapter1Complete from false to true, as in the real game
// (only Reset turns it back, and Reset destroys the engine). So an id dropped
// for lost relevance can never become relevant again.
//
// Half the cases are random entry mixes; the other half follow the Chapter 1
// story (quests, puzzle dialog, typing, solve, diary, Wallpaper_Scare) with
// random noise and gaps, so drops and several shows happen often.
//
// Reloads are included. A reload throws away the in-memory Quest_Queue, so the
// ids still queued at that moment are neither shown nor dropped. The check is
// therefore made per reload segment: within a segment, the non-dropped enqueued
// ids must equal the shown ids followed by the ids still queued at the end.

import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { runTimeline, shownOrder } from "./questSim.js";

// --- generators ---

// Realistic gaps: same instant, short, a few seconds, up to past the Idle_Period.
const dtArb = fc.oneof(
  { weight: 3, arbitrary: fc.constant(0) },
  { weight: 4, arbitrary: fc.integer({ min: 1, max: 500 }) },
  { weight: 4, arbitrary: fc.integer({ min: 501, max: 10_000 }) },
  { weight: 1, arbitrary: fc.integer({ min: 10_001, max: 70_000 }) },
);

// Engine events, enqueuing ones weighted up, unknown ones at a low weight.
const eventArb = fc.oneof(
  { weight: 4, arbitrary: fc.constant({ type: "desktopShown" }) },
  {
    weight: 4,
    arbitrary: fc
      .constantFrom("explorer", "explorer", "notes", "recycle")
      .map((appId) => ({ type: "appOpened", appId })),
  },
  { weight: 3, arbitrary: fc.constant({ type: "diaryOpenedAfterSolve" }) },
  { weight: 2, arbitrary: fc.constant({ type: "dialogOpened" }) },
  { weight: 2, arbitrary: fc.constant({ type: "dialogClosed" }) },
  { weight: 1, arbitrary: fc.constant({ type: "wallpaperShown" }) },
  { weight: 1, arbitrary: fc.constant({ type: "wallpaperClosed" }) },
  { weight: 2, arbitrary: fc.boolean().map((hidden) => ({ type: "visibility", hidden })) },
  { weight: 1, arbitrary: fc.constant({ type: "activity" }) },
  { weight: 2, arbitrary: fc.constant({ type: "toastClosed" }) },
  { weight: 1, arbitrary: fc.constant({ type: "tick" }) },
  {
    weight: 1,
    arbitrary: fc.constantFrom(
      { type: "bogus" },
      { type: "appOpened", appId: 42 },
      { type: "appOpened" },
      null,
    ),
  },
);

// One timeline entry: an event, a keystroke, a progress flip, a pause, or a reload.
const entryArb = fc.oneof(
  { weight: 12, arbitrary: fc.record({ dt: dtArb, event: eventArb }) },
  { weight: 2, arbitrary: dtArb.map((dt) => ({ dt, keystroke: true })) },
  { weight: 2, arbitrary: dtArb.map((dt) => ({ dt, progress: { chapter1Complete: true } })) },
  { weight: 1, arbitrary: dtArb.map((dt) => ({ dt })) },
  { weight: 1, arbitrary: dtArb.map((dt) => ({ dt, reload: true })) },
);

// Ends event-driven holds and lets time run, so queued ids get their chance.
const DRAIN_TAIL = Object.freeze([
  { event: { type: "dialogClosed" } },
  { event: { type: "wallpaperClosed" } },
  { event: { type: "visibility", hidden: false } },
  { dt: 100_000 },
]);

// The Chapter 1 flow: quests arrive, the puzzle dialog holds them, solving flips
// progress, then the diary and the Wallpaper_Scare. Ids still queued at the
// flip (learn-print, the reminder) get dropped.
const STORY = Object.freeze([
  { event: { type: "desktopShown" } },
  { event: { type: "appOpened", appId: "explorer" } },
  { event: { type: "dialogOpened" } },
  { keystroke: true },
  { progress: { chapter1Complete: true } },
  { event: { type: "dialogClosed" } },
  { event: { type: "diaryOpenedAfterSolve" } },
  { event: { type: "wallpaperShown" } },
  { event: { type: "wallpaperClosed" } },
]);

// Each story step is usually kept, gets its own dt, and has random noise before it.
const storyArb = fc
  .tuple(
    ...STORY.map((part) =>
      fc
        .record({
          keep: fc.integer({ min: 0, max: 9 }),
          dt: dtArb,
          noise: fc.array(entryArb, { maxLength: 3 }),
        })
        .map(({ keep, dt, noise }) => (keep > 0 ? [...noise, { ...part, dt }] : noise)),
    ),
  )
  .map((parts) => parts.flat());

const caseArb = fc.record({
  startComplete: fc.oneof(
    { weight: 4, arbitrary: fc.constant(false) },
    { weight: 1, arbitrary: fc.constant(true) },
  ),
  entries: fc.oneof(fc.array(entryArb, { minLength: 1, maxLength: 40 }), storyArb),
  drain: fc.boolean(),
});

// --- checking ---

// Records with startSeq <= seq < endSeq.
function inRange(records, startSeq, endSeq) {
  return records.filter((r) => r.seq >= startSeq && r.seq < endSeq);
}

// Checks one reload segment and returns its shown ids.
function checkSegment(result, startSeq, endSeq) {
  const enqueued = inRange(result.enqueues, startSeq, endSeq).map((r) => r.id);
  const dropped = new Set(inRange(result.drops, startSeq, endSeq).map((r) => r.id));
  const shown = inRange(result.log, startSeq, endSeq)
    .filter((e) => e.type === "show")
    .map((e) => e.id);
  const endState = endSeq === Infinity ? result.state : result.trace[endSeq - 1].state;

  // With monotonic progress an id is enqueued at most once per segment (R3.1).
  assert.equal(new Set(enqueued).size, enqueued.length, `duplicate enqueue: ${enqueued}`);

  // Queue order minus drops = shown ids, then whatever is still waiting (R4.2).
  const kept = enqueued.filter((id) => !dropped.has(id));
  const waiting = endState.queue;
  assert.deepEqual(
    [...shown, ...waiting],
    kept,
    `segment [${startSeq}, ${endSeq}): shown ${JSON.stringify(shown)} + waiting ` +
      `${JSON.stringify(waiting)} != enqueued minus drops ${JSON.stringify(kept)}`,
  );
  return kept.slice(0, kept.length - waiting.length);
}

// Full Property 2 check on one harness result.
function checkOrder(result) {
  const cuts = [...result.reloads.map((r) => r.seq), Infinity];
  const expected = [];
  let start = 0;
  for (const cut of cuts) {
    expected.push(...checkSegment(result, start, cut));
    start = cut;
  }
  const shown = shownOrder(result);
  assert.deepEqual(shown, expected);

  // A dropped id is never added to shownIds, never shown, never saved (R3.6).
  for (const drop of result.drops) {
    assert.ok(!result.trace[drop.seq].state.shownIds.includes(drop.id), `dropped ${drop.id} in shownIds`);
    assert.ok(!shown.includes(drop.id), `dropped ${drop.id} was shown`);
    assert.ok(!result.state.shownIds.includes(drop.id), `dropped ${drop.id} in final shownIds`);
    assert.ok(!result.progress.shownQuestIds.includes(drop.id), `dropped ${drop.id} was saved`);
  }
  return shown;
}

// --- tests ---

test("Property 2: shown order equals queue order minus drops", (t) => {
  const seen = { runs: 0, severalShown: 0, withDrops: 0, reloadDiscards: 0 };

  fc.assert(
    fc.property(caseArb, ({ startComplete, entries, drain }) => {
      const timeline = drain ? [...entries, ...DRAIN_TAIL] : entries;
      const result = runTimeline(timeline, { progress: { chapter1Complete: startComplete } });
      const shown = checkOrder(result);

      seen.runs += 1;
      if (result.enqueues.length >= 3 && shown.length >= 3) seen.severalShown += 1;
      if (result.drops.length > 0) seen.withDrops += 1;
      if (result.reloads.some((r) => result.trace[r.seq - 1].state.queue.length > 0)) {
        seen.reloadDiscards += 1;
      }
    }),
    { numRuns: 300 },
  );

  // The generator must exercise the property, not pass on empty runs.
  t.diagnostic(JSON.stringify(seen));
  assert.ok(seen.severalShown >= 15, `only ${seen.severalShown} runs showed 3+ ids`);
  assert.ok(seen.withDrops >= 5, `only ${seen.withDrops} runs had drops`);
});

test("example: learn-print is dropped after Chapter 1 completes while it waits", () => {
  const result = runTimeline([
    { event: { type: "desktopShown" } }, // find-diary shows at once
    { dt: 1_000, event: { type: "appOpened", appId: "explorer" } }, // learn-print waits
    { dt: 1_000, progress: { chapter1Complete: true } }, // learn-print no longer relevant
    { dt: 10_000 }, // find-diary auto-closes, learn-print is dropped
    { event: { type: "diaryOpenedAfterSolve" } }, // diary-unlocked, then messages-db (R3.2)
    { dt: 30_000 },
  ]);
  assert.deepEqual(result.enqueues.map((r) => r.id), [
    "find-diary",
    "learn-print",
    "diary-unlocked",
    "messages-db",
  ]);
  assert.deepEqual(result.drops.map((r) => r.id), ["learn-print"]);
  assert.deepEqual(checkOrder(result), ["find-diary", "diary-unlocked", "messages-db"]);
});
