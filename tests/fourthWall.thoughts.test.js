// Unit tests for the two Fourth_Wall Thoughts: catalog entries, trigger types,
// freezing, validation, the two engine events, and no catch-up for any
// migrated version (hallowin-fourth-wall R7, R12.2h).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  THOUGHT_CATALOG,
  THOUGHT_IDS,
  THOUGHT_TRIGGERS,
  getThought,
  validateThought,
  catchUpHolds,
  catchUpIds,
} from "../src/game/thoughts.js";
import { createThoughtState, reduceThought, THOUGHT_DELAY_MS } from "../src/game/thoughtEngine.js";
import { defaultProgress, migrateProgress, deserializeProgress } from "../src/game/progress.js";

const NEW_IDS = ["t-cameback", "t-ghostcursor"];

// The two entries of R7.1, copied from the requirement, not from the source.
const CAMEBACK = { id: "t-cameback", trigger: { type: "cameBack" }, level: 0, text: "You came back. I knew you would." };
const GHOSTCURSOR = { id: "t-ghostcursor", trigger: { type: "ghostCursorOpened" }, level: 4, text: "I didn't click that." };

// Progress at Chapter_Level `level` (0 to 6), Tutorial_Done set.
function progressAt(level) {
  const p = defaultProgress();
  p.tutorialComplete = true;
  for (let n = 1; n <= 6; n++) p[`chapter${n}Complete`] = level >= n;
  return p;
}

// ---- Catalog (R7.1, R7.3, R7.4) -------------------------------------------------

test("catalog entries 13 and 14 are t-cameback and t-ghostcursor, right after t-choice", () => {
  assert.equal(THOUGHT_CATALOG.length, 14);
  assert.equal(THOUGHT_CATALOG[11].id, "t-choice");
  assert.deepStrictEqual(THOUGHT_CATALOG[12], CAMEBACK);
  assert.deepStrictEqual(THOUGHT_CATALOG[13], GHOSTCURSOR);
  assert.deepStrictEqual(THOUGHT_IDS.slice(12), NEW_IDS);
  assert.equal(getThought("t-cameback"), THOUGHT_CATALOG[12]);
  assert.equal(getThought("t-ghostcursor"), THOUGHT_CATALOG[13]);
  // Neither is a Follower.
  assert.ok(!Object.hasOwn(THOUGHT_CATALOG[12], "after"));
  assert.ok(!Object.hasOwn(THOUGHT_CATALOG[13], "after"));
});

test("THOUGHT_TRIGGERS appends cameBack and ghostCursorOpened after the three existing types", () => {
  assert.deepStrictEqual([...THOUGHT_TRIGGERS], [
    "desktopShown", "diaryOpenedAfterSolve", "fileOpenedAfterSolve",
    "cameBack", "ghostCursorOpened",
  ]);
  assert.ok(Object.isFrozen(THOUGHT_TRIGGERS));
});

test("both new Thoughts and their triggers are deeply frozen", () => {
  for (const id of NEW_IDS) {
    const t = getThought(id);
    assert.ok(Object.isFrozen(t), id);
    assert.ok(Object.isFrozen(t.trigger), `${id} trigger`);
    assert.throws(() => { t.text = "changed"; }, TypeError);
    assert.throws(() => { t.level = 1; }, TypeError);
    assert.throws(() => { t.trigger.type = "desktopShown"; }, TypeError);
  }
  assert.equal(getThought("t-cameback").text, CAMEBACK.text);
  assert.equal(getThought("t-ghostcursor").trigger.type, "ghostCursorOpened");
});

test("validateThought returns [] for both new Thoughts", () => {
  for (const id of NEW_IDS) assert.deepStrictEqual(validateThought(getThought(id)), [], id);
  // Plain copies from the requirement validate too.
  assert.deepStrictEqual(validateThought(CAMEBACK), []);
  assert.deepStrictEqual(validateThought(GHOSTCURSOR), []);
});

// ---- Engine events (R7.5, R7.6, R7.10) ------------------------------------------

test("reduceThought with { type: 'cameBack' } offers t-cameback at now + THOUGHT_DELAY_MS", () => {
  const state = createThoughtState();
  const now = 5000;
  const next = reduceThought(state, { type: "cameBack" }, { now, typing: false, progress: defaultProgress() });
  assert.deepStrictEqual(next.queue, [{ id: "t-cameback", dueAt: now + THOUGHT_DELAY_MS }]);
  assert.deepStrictEqual(state.queue, [], "input state is not mutated");
});

test("reduceThought with { type: 'ghostCursorOpened' } offers t-ghostcursor at now + THOUGHT_DELAY_MS", () => {
  const state = createThoughtState();
  const now = 123456;
  const next = reduceThought(state, { type: "ghostCursorOpened" }, { now, typing: false, progress: progressAt(4) });
  assert.deepStrictEqual(next.queue, [{ id: "t-ghostcursor", dueAt: now + THOUGHT_DELAY_MS }]);
});

test("the new events are offered while typing and are not offered again once shown", () => {
  const typing = reduceThought(createThoughtState(), { type: "cameBack" }, { now: 0, typing: true, progress: null });
  assert.deepStrictEqual(typing.queue, [{ id: "t-cameback", dueAt: THOUGHT_DELAY_MS }]);

  const shown = createThoughtState({ shownIds: NEW_IDS });
  const ctx = { now: 1000, typing: false, progress: progressAt(6) };
  assert.equal(reduceThought(shown, { type: "cameBack" }, ctx), shown);
  assert.equal(reduceThought(shown, { type: "ghostCursorOpened" }, ctx), shown);
});

test("an unknown event type is still ignored and returns the same state", () => {
  const state = createThoughtState();
  const ctx = { now: 1000, typing: false, progress: progressAt(6) };
  for (const type of ["comeBack", "ghostCursor", "cameback", "tabTitle", "fileGlitch", "lateNight", "", undefined]) {
    assert.equal(reduceThought(state, { type }, ctx), state, String(type));
  }
});

test("the desktopShown catch-up walk never offers t-cameback or t-ghostcursor", () => {
  for (let level = 0; level <= 6; level++) {
    const next = reduceThought(createThoughtState(), { type: "desktopShown" }, { now: 0, typing: false, progress: progressAt(level) });
    const ids = next.queue.map((e) => e.id);
    for (const id of NEW_IDS) assert.ok(!ids.includes(id), `level ${level}: ${id}`);
  }
});

// ---- Catch-up (R7.7, R7.8, R7.9) ------------------------------------------------

test("catchUpHolds is false for both new ids for any Progress, without throwing", () => {
  const throwing = new Proxy({}, { get() { throw new Error("boom"); } });
  const values = [
    undefined, null, 0, "x", [], {}, throwing,
    defaultProgress(), defaultProgress(true),
    { ...progressAt(6), endingChosen: "A", shownThoughtIds: [...THOUGHT_IDS] },
  ];
  for (let level = 0; level <= 6; level++) values.push(progressAt(level));
  for (const progress of values) {
    for (const id of NEW_IDS) assert.equal(catchUpHolds(id, progress), false, id);
  }
});

test("catchUpIds at every Chapter_Level includes neither new id", () => {
  for (let level = 0; level <= 6; level++) {
    const ids = catchUpIds(progressAt(level));
    for (const id of NEW_IDS) assert.ok(!ids.includes(id), `level ${level}: ${id}`);
  }
  // At level 6 the catch-up is exactly the twelve story Thoughts.
  assert.deepStrictEqual(catchUpIds(progressAt(6)), THOUGHT_IDS.slice(0, 12));
});

// One valid save of each version 1 to 7, each at the highest Chapter_Level its
// version can express, so the catch-up would include every story Thought it can.
const V1 = { version: 1, bootSeen: true, stickyDismissed: true, hintLevel: 1, tutorialComplete: true, calmMode: false };
const V2 = { ...V1, version: 2, chapter1Complete: true, chapter1HintLevel: 0 };
const V3 = { ...V2, version: 3, shownQuestIds: ["find-diary"] };
const V4 = { ...V3, version: 4, chapter2Complete: true, chapter2HintLevel: 2, chapter3Complete: true, chapter3HintLevel: 0 };
const V5 = {
  ...V4,
  version: 5,
  chapter4Complete: true,
  chapter4HintLevel: 0,
  chapter5Complete: true,
  chapter5HintLevel: 1,
  chapter6Complete: true,
  chapter6HintLevel: 0,
  endingChosen: "A",
};
const V6 = { ...V5, version: 6, shownThoughtIds: ["t-desktop", "t-trace"] };
const V7 = { ...V6, version: 7, shownThoughtIds: ["t-desktop", "t-diary", "t-choice"] };
const SAVES = [V1, V2, V3, V4, V5, V6, V7];

test("a migrated save of every version 1 to 7 gets neither new id in catchUpIds or shownThoughtIds", () => {
  for (const save of SAVES) {
    for (const p of [migrateProgress(structuredClone(save)), deserializeProgress(JSON.stringify(save))]) {
      assert.equal(p.version, 8, `v${save.version} migrates`);
      const caught = catchUpIds(p);
      for (const id of NEW_IDS) {
        assert.ok(!caught.includes(id), `v${save.version} catchUpIds: ${id}`);
        assert.ok(!p.shownThoughtIds.includes(id), `v${save.version} shownThoughtIds: ${id}`);
      }
    }
  }
});

test("migration keeps the expected thought lists for the version 5 to 7 saves", () => {
  // Version 5 catches up all twelve story Thoughts; versions 6 and 7 keep their lists.
  assert.deepStrictEqual(migrateProgress(structuredClone(V5)).shownThoughtIds, THOUGHT_IDS.slice(0, 12));
  assert.deepStrictEqual(migrateProgress(structuredClone(V6)).shownThoughtIds, ["t-desktop", "t-trace"]);
  assert.deepStrictEqual(migrateProgress(structuredClone(V7)).shownThoughtIds, ["t-desktop", "t-diary", "t-choice"]);
});
