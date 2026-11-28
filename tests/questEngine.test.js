import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createQuestState,
  reduce,
  step,
  holdReason,
  takeNext,
  nextWakeAt,
  activeQuestId,
  IDLE_PERIOD_MS,
  NEXT_TOAST_GAP_MS,
  WALLPAPER_GAP_MS,
  WALLPAPER_GAP_MIN_MS,
  WALLPAPER_GAP_MAX_MS,
} from "../src/game/questEngine.js";

const incomplete = { chapter1Complete: false };
const complete = { chapter1Complete: true };

// Builds the ctx the engine reads: time, progress and typing state.
function ctx(now, progress = incomplete, typing = false) {
  return { now, progress, typing };
}

// Applies events in order at the same time and progress.
function reduceAll(state, events, c) {
  return events.reduce((s, e) => reduce(s, e, c), state);
}

// Queue with two showable ids for Chapter 1 not complete.
function twoQueued(now = 0) {
  return reduceAll(
    createQuestState({ now }),
    [{ type: "desktopShown" }, { type: "appOpened", appId: "explorer" }],
    ctx(now),
  );
}

// --- R2.6: messages-db catch-up ---

test("desktopShown with chapter1Complete true queues messages-db (catch-up)", () => {
  const s = reduce(createQuestState(), { type: "desktopShown" }, ctx(0, complete));
  assert.deepEqual(s.queue, ["messages-db"]);
});

test("catch-up queues and shows messages-db after a reload that lost the queue", () => {
  const s0 = createQuestState({ shownIds: ["find-diary", "learn-print", "diary-unlocked"] });
  const s = reduce(s0, { type: "desktopShown" }, ctx(0, complete));
  assert.deepEqual(s.queue, ["messages-db"]);
  const r = takeNext(s, ctx(0, complete));
  assert.equal(r.showId, "messages-db");
  assert.deepEqual(r.state.shownIds, ["find-diary", "learn-print", "diary-unlocked", "messages-db"]);
});

test("catch-up does not queue messages-db again once it was shown", () => {
  const s0 = createQuestState({ shownIds: ["diary-unlocked", "messages-db"] });
  const s = reduce(s0, { type: "desktopShown" }, ctx(0, complete));
  assert.deepEqual(s.queue, []);
});

test("desktopShown with chapter1Complete false queues only find-diary", () => {
  const s = reduce(createQuestState(), { type: "desktopShown" }, ctx(0, incomplete));
  assert.deepEqual(s.queue, ["find-diary"]);
});

// --- R3.2: diary-unlocked followed directly by messages-db ---

test("diaryOpenedAfterSolve queues diary-unlocked then messages-db directly after", () => {
  const s0 = createQuestState({ shownIds: ["find-diary", "learn-print"] });
  const s = reduce(s0, { type: "diaryOpenedAfterSolve" }, ctx(0, complete));
  assert.deepEqual(s.queue, ["diary-unlocked", "messages-db"]);
});

test("messages-db shows right after diary-unlocked closes", () => {
  let s = reduce(createQuestState(), { type: "diaryOpenedAfterSolve" }, ctx(0, complete));
  let r = takeNext(s, ctx(0, complete));
  assert.equal(r.showId, "diary-unlocked");
  s = reduce(r.state, { type: "toastClosed" }, ctx(1000, complete));
  r = takeNext(s, ctx(1000 + NEXT_TOAST_GAP_MS, complete));
  assert.equal(r.showId, "messages-db");
  assert.deepEqual(r.state.shownIds, ["diary-unlocked", "messages-db"]);
});

// --- R3.3: only the File_Explorer window matches appOpened ---

test("appOpened with notes or recycle enqueues nothing", () => {
  const s0 = createQuestState();
  for (const appId of ["notes", "recycle"]) {
    const s = reduce(s0, { type: "appOpened", appId }, ctx(0));
    assert.deepEqual(s.queue, [], appId);
    assert.deepEqual(s, s0, appId);
  }
});

test("appOpened with explorer enqueues learn-print", () => {
  const s = reduce(createQuestState(), { type: "appOpened", appId: "explorer" }, ctx(0));
  assert.deepEqual(s.queue, ["learn-print"]);
});

// --- R3.4: later diary openings are ignored ---

test("a second diaryOpenedAfterSolve after the first is shown enqueues nothing", () => {
  const c = ctx(0, complete);
  let s = reduce(createQuestState(), { type: "diaryOpenedAfterSolve" }, c);
  let r = takeNext(s, c);
  assert.equal(r.showId, "diary-unlocked");
  s = reduce(r.state, { type: "toastClosed" }, ctx(100, complete));
  r = takeNext(s, ctx(500, complete));
  assert.equal(r.showId, "messages-db");
  s = reduce(r.state, { type: "toastClosed" }, ctx(600, complete));

  const again = reduce(s, { type: "diaryOpenedAfterSolve" }, ctx(700, complete));
  assert.deepEqual(again.queue, []);
  assert.deepEqual(again.shownIds, ["diary-unlocked", "messages-db"]);
});

test("a second diaryOpenedAfterSolve while messages-db waits adds no duplicate", () => {
  const c = ctx(0, complete);
  const s = reduce(createQuestState(), { type: "diaryOpenedAfterSolve" }, c);
  const shown = takeNext(s, c).state;
  assert.deepEqual(shown.queue, ["messages-db"]);
  const again = reduce(shown, { type: "diaryOpenedAfterSolve" }, ctx(10, complete));
  assert.deepEqual(again.queue, ["messages-db"]);
});

// --- R4.3: 300 ms gap after a close ---

test("the next toast waits 300 ms after a close, within the 500 ms limit", () => {
  assert.equal(NEXT_TOAST_GAP_MS, 300);
  assert.ok(NEXT_TOAST_GAP_MS <= 500);

  const first = takeNext(twoQueued(), ctx(0));
  assert.equal(first.showId, "find-diary");
  assert.equal(holdReason(first.state, ctx(0)), "visible");

  const closed = step(first.state, { type: "toastClosed" }, ctx(1000));
  assert.equal(closed.closedId, "find-diary");
  assert.equal(closed.showId, null);
  assert.equal(holdReason(closed.state, ctx(1000)), "toastGap");
  assert.equal(holdReason(closed.state, ctx(1299)), "toastGap");
  assert.equal(nextWakeAt(closed.state, ctx(1000)), 1300);
  assert.equal(takeNext(closed.state, ctx(1299)).showId, null);

  assert.equal(holdReason(closed.state, ctx(1300)), null);
  const next = step(closed.state, { type: "tick" }, ctx(1300));
  assert.equal(next.showId, "learn-print");
  assert.deepEqual(next.state.shownIds, ["find-diary", "learn-print"]);
});

// --- R5.6, R5.7: wallpaper gap of 1000 ms ---

test("a queued toast shows 1000 ms after the Wallpaper_Scare_Toast closes", () => {
  assert.equal(WALLPAPER_GAP_MS, 1000);
  assert.ok(WALLPAPER_GAP_MS >= WALLPAPER_GAP_MIN_MS && WALLPAPER_GAP_MS <= WALLPAPER_GAP_MAX_MS);

  let s = reduce(createQuestState(), { type: "wallpaperShown" }, ctx(0));
  s = reduce(s, { type: "desktopShown" }, ctx(100));
  assert.equal(holdReason(s, ctx(100)), "wallpaper");
  assert.equal(takeNext(s, ctx(4000)).showId, null);

  s = reduce(s, { type: "wallpaperClosed" }, ctx(5000));
  assert.equal(holdReason(s, ctx(5000)), "wallpaperGap");
  assert.equal(holdReason(s, ctx(5999)), "wallpaperGap");
  assert.equal(nextWakeAt(s, ctx(5000)), 6000);
  assert.equal(takeNext(s, ctx(5999)).showId, null);

  assert.equal(holdReason(s, ctx(6000)), null);
  assert.equal(takeNext(s, ctx(6000)).showId, "find-diary");
});

test("a dialog that closes inside the wallpaper gap does not shorten it", () => {
  let s = reduce(createQuestState(), { type: "desktopShown" }, ctx(0));
  s = reduceAll(s, [{ type: "wallpaperShown" }, { type: "dialogOpened" }], ctx(10));
  s = reduce(s, { type: "wallpaperClosed" }, ctx(5000));
  s = reduce(s, { type: "dialogClosed" }, ctx(5200));
  assert.equal(holdReason(s, ctx(5200)), "wallpaperGap");
  assert.equal(takeNext(s, ctx(5899)).showId, null);
  assert.equal(takeNext(s, ctx(6000)).showId, "find-diary");
});

test("wallpaperClosed while the Wallpaper_Scare_Toast is not visible is ignored", () => {
  const s0 = twoQueued();
  assert.equal(reduce(s0, { type: "wallpaperClosed" }, ctx(500)), s0);

  let s = reduce(createQuestState(), { type: "wallpaperShown" }, ctx(0));
  s = reduce(s, { type: "desktopShown" }, ctx(0));
  s = reduce(s, { type: "wallpaperClosed" }, ctx(0));
  const stray = reduce(s, { type: "wallpaperClosed" }, ctx(501));
  assert.equal(stray, s);
  assert.equal(stray.wallpaperClosedAt, 0);
  assert.equal(nextWakeAt(stray, ctx(501)), WALLPAPER_GAP_MS);
  assert.equal(takeNext(stray, ctx(WALLPAPER_GAP_MS)).showId, "find-diary");
});

// --- R3.7: unknown events and unknown ids ---

test("an unknown event leaves the state unchanged", () => {
  const s0 = twoQueued();
  const snapshot = structuredClone(s0);
  for (const event of [{ type: "bogus" }, { type: 42 }, {}, null, undefined, "desktopShown"]) {
    assert.equal(reduce(s0, event, ctx(5000)), s0);
  }
  assert.deepEqual(s0, snapshot);
});

test("appOpened with an unknown or missing appId leaves the state unchanged", () => {
  const s0 = createQuestState();
  assert.deepEqual(reduce(s0, { type: "appOpened", appId: "bogus" }, ctx(0)), s0);
  assert.deepEqual(reduce(s0, { type: "appOpened" }, ctx(0)), s0);
});

test("unknown saved ids are ignored by createQuestState", () => {
  const s = createQuestState({ shownIds: ["nope", "find-diary", 7, "find-diary"] });
  assert.deepEqual(s.shownIds, ["find-diary"]);
});

test("an unknown queued id is dropped without showing or saving it", () => {
  const s0 = { ...createQuestState(), queue: ["nope"] };
  const r = takeNext(s0, ctx(0));
  assert.equal(r.showId, null);
  assert.deepEqual(r.state.queue, []);
  assert.deepEqual(r.state.shownIds, []);
  assert.deepEqual(s0.queue, ["nope"]);
});

// --- R6.7: no reminder without an Active_Quest ---

test("no reminder when no quest was shown", () => {
  const s0 = createQuestState({ now: 0 });
  assert.equal(activeQuestId(s0, incomplete), null);
  const s = reduce(s0, { type: "tick" }, ctx(IDLE_PERIOD_MS * 3));
  assert.deepEqual(s.queue, []);
  assert.equal(nextWakeAt(s0, ctx(0)), null);
});

test("no reminder when the Active_Quest is no longer relevant", () => {
  const s0 = createQuestState({ shownIds: ["find-diary"], now: 0 });
  assert.equal(activeQuestId(s0, complete), null);
  const s = reduce(s0, { type: "tick" }, ctx(IDLE_PERIOD_MS * 2, complete));
  assert.deepEqual(s.queue, []);
});

test("no reminder when the Active_Quest has no Idle_Reminder", () => {
  const shownIds = ["find-diary", "learn-print", "diary-unlocked", "messages-db"];
  const s0 = createQuestState({ shownIds, now: 0 });
  assert.equal(activeQuestId(s0, complete), "messages-db");
  const s = reduce(s0, { type: "tick" }, ctx(IDLE_PERIOD_MS * 2, complete));
  assert.deepEqual(s.queue, []);
});

test("the reminder is queued after a full Idle_Period while find-diary is active", () => {
  const s0 = createQuestState({ shownIds: ["find-diary"], now: 0 });
  assert.deepEqual(reduce(s0, { type: "tick" }, ctx(IDLE_PERIOD_MS - 1)).queue, []);
  assert.deepEqual(reduce(s0, { type: "tick" }, ctx(IDLE_PERIOD_MS)).queue, ["find-diary-reminder"]);
});
