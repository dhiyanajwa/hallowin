// Feature: hallowin-phase3-quest-notifications, Property 6: Irrelevant queued notifications are never shown. For any timeline in which chapter1Complete may flip between enqueue and show, every shown id's Relevance_Condition holds against the progress at its show time.
// **Validates: Requirements 3.6, 12.2**
//
// Timelines run through the shared harness (tests/questSim.js) on a fake clock.
// The oracle reads RELEVANCE from quests.js directly, not the engine's
// isRelevant, so a bug in the engine's relevance check is not mirrored here.
//
// Property 2 would still pass if an irrelevant queue head were shown instead of
// dropped (it would just count as "not dropped"). This file catches exactly
// that: every show is checked against the session progress of its own step,
// and every drop must be an id that was irrelevant at that step.
//
// Two modes:
// - monotonic: chapter1Complete only goes false -> true, as in the real game.
//   A dropped id can then never become relevant again, so it is never shown.
// - both: chapter1Complete flips either way. A dropped id may be re-enqueued
//   later (a drop does not add it to shownIds), so a later show of it must
//   follow a fresh enqueue.
//
// Most cases are built from "held flip" blocks: enqueue, start a hold (dialog,
// typing, Wallpaper_Scare_Toast or hidden page), flip chapter1Complete while the
// ids wait, then end the hold. Coverage is asserted at the end.

import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { runTimeline } from "./questSim.js";
import { getQuest, RELEVANCE } from "../src/game/quests.js";

// --- oracle ---

// Relevance_Condition of def against progress, read from the catalog data.
function relevantOracle(def, progress) {
  if (def.relevance === undefined) return true;
  return RELEVANCE[def.relevance](progress) === true;
}

// --- generators ---

const dtArb = fc.oneof(
  { weight: 3, arbitrary: fc.constant(0) },
  { weight: 4, arbitrary: fc.integer({ min: 1, max: 500 }) },
  { weight: 4, arbitrary: fc.integer({ min: 501, max: 10_000 }) },
  { weight: 1, arbitrary: fc.integer({ min: 10_001, max: 70_000 }) },
);

// Events that can append ids to the Quest_Queue.
const enqueueEventArb = fc.constantFrom(
  { type: "desktopShown" },
  { type: "appOpened", appId: "explorer" },
  { type: "diaryOpenedAfterSolve" },
);

// Any engine event, unknown ones at a low weight.
const eventArb = fc.oneof(
  { weight: 6, arbitrary: enqueueEventArb },
  { weight: 1, arbitrary: fc.constantFrom("notes", "recycle").map((appId) => ({ type: "appOpened", appId })) },
  { weight: 2, arbitrary: fc.constant({ type: "dialogOpened" }) },
  { weight: 2, arbitrary: fc.constant({ type: "dialogClosed" }) },
  { weight: 1, arbitrary: fc.constant({ type: "wallpaperShown" }) },
  { weight: 1, arbitrary: fc.constant({ type: "wallpaperClosed" }) },
  { weight: 2, arbitrary: fc.boolean().map((hidden) => ({ type: "visibility", hidden })) },
  { weight: 1, arbitrary: fc.constant({ type: "activity" }) },
  { weight: 2, arbitrary: fc.constant({ type: "toastClosed" }) },
  { weight: 1, arbitrary: fc.constant({ type: "tick" }) },
  { weight: 1, arbitrary: fc.constantFrom({ type: "bogus" }, { type: "appOpened" }, null) },
);

// A chapter1Complete flip. Monotonic mode only ever sets it to true.
const flipArb = (monotonic) =>
  (monotonic ? fc.constant(true) : fc.boolean()).map((value) => ({ chapter1Complete: value }));

// One random entry: event, keystroke, flip, pause or reload.
const entryArb = (monotonic) =>
  fc.oneof(
    { weight: 10, arbitrary: fc.record({ dt: dtArb, event: eventArb }) },
    { weight: 2, arbitrary: dtArb.map((dt) => ({ dt, keystroke: true })) },
    { weight: 3, arbitrary: fc.record({ dt: dtArb, progress: flipArb(monotonic) }) },
    { weight: 1, arbitrary: dtArb.map((dt) => ({ dt })) },
    { weight: 1, arbitrary: dtArb.map((dt) => ({ dt, reload: true })) },
  );

// Hold start and end entries. Typing ends by itself after the Typing_Window.
const HOLDS = Object.freeze({
  dialog: [{ event: { type: "dialogOpened" } }, { event: { type: "dialogClosed" } }],
  typing: [{ keystroke: true }, null],
  wallpaper: [{ event: { type: "wallpaperShown" } }, { event: { type: "wallpaperClosed" } }],
  hidden: [{ event: { type: "visibility", hidden: true } }, { event: { type: "visibility", hidden: false } }],
});

// Enqueue, hold, flip while the ids wait, release, let time run.
const heldFlipBlockArb = (monotonic) =>
  fc
    .record({
      enqueues: fc.array(enqueueEventArb, { minLength: 1, maxLength: 3 }),
      hold: fc.constantFrom(...Object.keys(HOLDS)),
      holdDt: fc.integer({ min: 0, max: 300 }),
      flip: flipArb(monotonic),
      flipDt: fc.integer({ min: 0, max: 2_500 }), // inside the 3 s Typing_Window
      releaseDt: fc.integer({ min: 0, max: 5_000 }),
      afterDt: fc.integer({ min: 0, max: 20_000 }),
      noise: fc.array(entryArb(monotonic), { maxLength: 2 }),
    })
    .map(({ enqueues, hold, holdDt, flip, flipDt, releaseDt, afterDt, noise }) => {
      const [start, end] = HOLDS[hold];
      return [
        ...noise,
        ...enqueues.map((event) => ({ dt: 50, event })),
        { ...start, dt: holdDt },
        { dt: flipDt, progress: flip },
        end ? { ...end, dt: releaseDt } : { dt: releaseDt },
        { dt: afterDt },
      ];
    });

const entriesArb = (monotonic) =>
  fc.oneof(
    { weight: 1, arbitrary: fc.array(entryArb(monotonic), { minLength: 1, maxLength: 40 }) },
    {
      weight: 2,
      arbitrary: fc
        .array(heldFlipBlockArb(monotonic), { minLength: 1, maxLength: 5 })
        .map((blocks) => blocks.flat()),
    },
  );

// Ends event-driven holds and lets queued ids get their chance.
const DRAIN_TAIL = Object.freeze([
  { event: { type: "dialogClosed" } },
  { event: { type: "wallpaperClosed" } },
  { event: { type: "visibility", hidden: false } },
  { dt: 100_000 },
]);

const caseArb = fc.boolean().chain((monotonic) =>
  fc.record({
    monotonic: fc.constant(monotonic),
    startComplete: fc.oneof(
      { weight: 3, arbitrary: fc.constant(false) },
      { weight: 1, arbitrary: fc.constant(true) },
    ),
    entries: entriesArb(monotonic),
    drain: fc.boolean(),
  }),
);

// --- checking ---

// Full Property 6 check on one harness result. Throws on a violation.
function checkRelevance(result, { monotonic }) {
  const shows = result.log.filter((e) => e.type === "show");

  // Every shown id was relevant against the progress of its own step (R3.6).
  for (const show of shows) {
    const def = getQuest(show.id);
    assert.ok(def, `shown id ${show.id} is not in the catalog`);
    const progress = result.trace[show.seq].progress;
    assert.ok(
      relevantOracle(def, progress),
      `${show.id} (${def.relevance}) shown at t=${show.t} seq=${show.seq} ` +
        `with chapter1Complete=${progress.chapter1Complete}`,
    );
  }

  // Every drop was an irrelevant id and was not recorded as shown (R3.6).
  for (const drop of result.drops) {
    const def = getQuest(drop.id);
    assert.ok(def, `dropped id ${drop.id} is not in the catalog`);
    const entry = result.trace[drop.seq];
    assert.ok(
      !relevantOracle(def, entry.progress),
      `${drop.id} dropped at seq=${drop.seq} while still relevant ` +
        `(chapter1Complete=${entry.progress.chapter1Complete})`,
    );
    assert.ok(!entry.state.shownIds.includes(drop.id), `dropped ${drop.id} added to shownIds`);
    assert.ok(entry.showId !== drop.id, `dropped ${drop.id} shown in the same step`);

    // A later show of the same id needs a fresh enqueue after the drop.
    for (const show of shows.filter((s) => s.id === drop.id && s.seq > drop.seq)) {
      const requeued = result.enqueues.some(
        (e) => e.id === drop.id && e.seq > drop.seq && e.seq <= show.seq,
      );
      assert.ok(requeued, `dropped ${drop.id} shown at seq=${show.seq} without a new enqueue`);
    }

    // With monotonic progress a dropped id never becomes relevant again.
    if (monotonic) {
      assert.ok(!shows.some((s) => s.id === drop.id), `dropped ${drop.id} was shown`);
      assert.ok(!result.state.shownIds.includes(drop.id), `dropped ${drop.id} in final shownIds`);
      assert.ok(!result.progress.shownQuestIds.includes(drop.id), `dropped ${drop.id} was saved`);
    }
  }
}

// True when a progress entry changed chapter1Complete while ids were queued.
function flippedWhileQueued(result) {
  return result.trace.some((entry, seq) => {
    if (entry.kind !== "set" || seq === 0) return false;
    const before = result.trace[seq - 1];
    return (
      before.state.queue.length > 0 &&
      before.progress.chapter1Complete !== entry.progress.chapter1Complete
    );
  });
}

// --- tests ---

test("Property 6: irrelevant queued notifications are never shown", (t) => {
  const seen = { runs: 0, flipWhileQueued: 0, withDrops: 0, flipAndDrop: 0, droppedComplete: 0, droppedIncomplete: 0 };

  fc.assert(
    fc.property(caseArb, ({ monotonic, startComplete, entries, drain }) => {
      const timeline = drain ? [...entries, ...DRAIN_TAIL] : entries;
      const result = runTimeline(timeline, { progress: { chapter1Complete: startComplete } });
      checkRelevance(result, { monotonic });

      seen.runs += 1;
      const flipped = flippedWhileQueued(result);
      if (flipped) seen.flipWhileQueued += 1;
      if (result.drops.length > 0) seen.withDrops += 1;
      if (flipped && result.drops.length > 0) seen.flipAndDrop += 1;
      if (result.drops.some((d) => getQuest(d.id).relevance === "chapter1Complete")) seen.droppedComplete += 1;
      if (result.drops.some((d) => getQuest(d.id).relevance === "chapter1Incomplete")) seen.droppedIncomplete += 1;
    }),
    { numRuns: 300 },
  );

  // The generator must flip while ids wait and produce drops of both relevance kinds.
  t.diagnostic(JSON.stringify(seen));
  assert.ok(seen.flipWhileQueued >= 30, `only ${seen.flipWhileQueued} runs flipped while queued`);
  assert.ok(seen.flipAndDrop >= 20, `only ${seen.flipAndDrop} runs flipped while queued and dropped`);
  assert.ok(seen.droppedIncomplete >= 5, `only ${seen.droppedIncomplete} runs dropped a chapter1Incomplete id`);
  assert.ok(seen.droppedComplete >= 3, `only ${seen.droppedComplete} runs dropped messages-db`);
});

test("example: learn-print waiting behind a dialog is dropped when Chapter 1 completes", () => {
  const result = runTimeline([
    { event: { type: "desktopShown" } }, // find-diary shows
    { dt: 500, event: { type: "appOpened", appId: "explorer" } }, // learn-print waits
    { dt: 500, event: { type: "dialogOpened" } }, // closes find-diary, holds the queue
    { dt: 1_000, progress: { chapter1Complete: true } }, // learn-print no longer relevant
    { dt: 1_000, event: { type: "dialogClosed" } }, // head checked: dropped
    { dt: 10_000 },
  ]);
  checkRelevance(result, { monotonic: true });
  assert.deepEqual(result.drops.map((d) => d.id), ["learn-print"]);
  assert.deepEqual(result.log.filter((e) => e.type === "show").map((e) => e.id), ["find-diary"]);
});

test("example: messages-db is dropped when chapter1Complete flips back while it waits", () => {
  const result = runTimeline(
    [
      { event: { type: "diaryOpenedAfterSolve" } }, // diary-unlocked shows, messages-db waits
      { dt: 1_000, keystroke: true },
      { dt: 1_000, progress: { chapter1Complete: false } }, // messages-db no longer relevant
      { dt: 20_000 },
    ],
    { progress: { chapter1Complete: true } },
  );
  checkRelevance(result, { monotonic: false });
  assert.deepEqual(result.drops.map((d) => d.id), ["messages-db"]);
  assert.deepEqual(result.log.filter((e) => e.type === "show").map((e) => e.id), ["diary-unlocked"]);
});

test("the checker rejects an irrelevant head that is shown instead of dropped", () => {
  // Hand-built log of the bug Property 2 cannot see: learn-print shown after the flip.
  const progressAt = (done) => ({ chapter1Complete: done, shownQuestIds: [] });
  const state = { shownIds: ["learn-print"], queue: [] };
  const fakeResult = {
    log: [{ t: 2_000, seq: 1, type: "show", id: "learn-print" }],
    trace: [
      { kind: "install", progress: progressAt(false), state: { shownIds: [], queue: [] }, showId: null },
      { kind: "step", progress: progressAt(true), state, showId: "learn-print" },
    ],
    drops: [],
    enqueues: [{ t: 0, seq: 0, id: "learn-print" }],
    state,
    progress: progressAt(true),
  };
  assert.throws(() => checkRelevance(fakeResult, { monotonic: true }), /learn-print .* shown/);
});
