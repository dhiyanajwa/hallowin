// Unit tests for lastSeenAt in the Fourth_Wall (src/os/fourthWall.js):
// Previous_Seen_At read before the install-time save, the { lastSeenAt } save
// at install and on every hidden transition whatever the Calm_Mode, level,
// typing, or block, failing and throwing saves, and no save after destroy.
// _Requirements: 5.1, 5.2, 5.8, 5.9, 9.8, 9.10, 12.2f_
import test from "node:test";
import assert from "node:assert/strict";
import { createFourthWallHarness, START_MS } from "./fourthWallHarness.js";
import { createVirtualClock, createFakeStore } from "./thoughtSim.js";
import { installFourthWall } from "../src/os/fourthWall.js";
import { clearScares } from "../src/game/scares.js";
import { defaultProgress, updateProgress } from "../src/game/progress.js";
import { COME_BACK_TITLE } from "../src/game/fourthWallRules.js";
import { makeDoc } from "./fakeDom.js";

// One hour before START_MS: a stored lastSeenAt from an earlier session.
const EARLIER_MS = START_MS - 60 * 60 * 1000;

function harness(t, options) {
  const h = createFourthWallHarness(options);
  t.after(h.cleanup);
  return h;
}

// Values of every { lastSeenAt } patch the Fourth_Wall sent.
function lastSeenValues(h) {
  return h.savesWith("lastSeenAt").map((s) => s.patch.lastSeenAt);
}

// ---- install (R5.1, R5.9) -------------------------------------------------

test("install reads Previous_Seen_At from stored progress, then saves { lastSeenAt: now }", (t) => {
  const h = harness(t, { stored: { lastSeenAt: EARLIER_MS } });
  assert.equal(h.fw.previousSeenAt, EARLIER_MS);
  assert.deepEqual(h.records.saves.map((s) => s.patch), [{ lastSeenAt: START_MS }]);
  assert.equal(h.records.saves[0].ok, true);
  assert.equal(h.savedProgress().lastSeenAt, START_MS);
});

test("install with no stored lastSeenAt gives a null Previous_Seen_At and still saves", (t) => {
  const h = harness(t);
  assert.equal(h.fw.previousSeenAt, null);
  assert.deepEqual(lastSeenValues(h), [START_MS]);
});

test("the read happens before the save: a store-backed getProgress still sees the old value", (t) => {
  // getProgress reads the live store, so a save before the read would make
  // Previous_Seen_At equal the install time and hide the absence (R5.9).
  const clock = createVirtualClock(START_MS);
  const store = createFakeStore({ initial: { ...defaultProgress(), lastSeenAt: EARLIER_MS } });
  const order = [];
  const doc = makeDoc();
  const fw = installFourthWall({
    doc,
    root: doc.body,
    getProgress: () => {
      order.push("read");
      return store.peek();
    },
    clock: clock.now,
    isHidden: () => false,
    onVisibilityChange: () => () => {},
    isCalmMode: () => false,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    updateProgress: (patch) => {
      order.push("save");
      return updateProgress(patch, { load: store.load, save: store.save });
    },
  });
  t.after(() => {
    fw.destroy();
    clearScares();
    clock.clearAll();
  });
  assert.equal(order[0], "read");
  assert.deepEqual(order.filter((x) => x === "save"), ["save"]);
  assert.ok(order.indexOf("read") < order.indexOf("save"));
  assert.equal(fw.previousSeenAt, EARLIER_MS);
  assert.equal(store.peek().lastSeenAt, START_MS);
});

// ---- hidden transitions (R5.2, R5.9) ----------------------------------------

test("every hidden transition saves { lastSeenAt: now }; becoming visible saves nothing", (t) => {
  const h = harness(t, { stored: { lastSeenAt: EARLIER_MS } });
  h.advance(5000);
  h.hide();
  assert.deepEqual(lastSeenValues(h), [START_MS, START_MS + 5000]);
  h.advance(1000);
  h.show();
  assert.equal(h.records.saves.length, 2);
  h.advance(7000);
  h.hide();
  assert.deepEqual(lastSeenValues(h), [START_MS, START_MS + 5000, START_MS + 13000]);
  assert.deepEqual(h.records.saves.map((s) => Object.keys(s.patch)), [["lastSeenAt"], ["lastSeenAt"], ["lastSeenAt"]]);
  assert.equal(h.savedProgress().lastSeenAt, START_MS + 13000);
  // Previous_Seen_At stays the value read at install (R5.9).
  assert.equal(h.fw.previousSeenAt, EARLIER_MS);
});

test("hidden save at Chapter_Level 0", (t) => {
  const h = harness(t, { level: 0 });
  h.advance(100);
  h.hide();
  assert.deepEqual(lastSeenValues(h), [START_MS, START_MS + 100]);
  assert.equal(h.startsOf("tabTitle").length, 0);
});

test("hidden save under Calm_Mode", (t) => {
  const h = harness(t, { level: 2, calm: true });
  h.advance(100);
  h.hide();
  assert.deepEqual(lastSeenValues(h), [START_MS, START_MS + 100]);
  assert.equal(h.doc.title, "HalloWin");
});

test("hidden save while the Scare_Gate reports typing", (t) => {
  const h = harness(t, { level: 2 });
  h.advance(100);
  h.keystroke();
  assert.equal(h.gate.isTyping(), true);
  h.hide();
  assert.deepEqual(lastSeenValues(h), [START_MS, START_MS + 100]);
  assert.equal(h.startsOf("tabTitle").length, 0);
});

test("hidden save while a Desktop_Dialog is open", (t) => {
  const h = harness(t, { level: 2 });
  h.setDialogOpen(true);
  h.advance(100);
  h.hide();
  assert.deepEqual(lastSeenValues(h), [START_MS, START_MS + 100]);
  assert.equal(h.startsOf("tabTitle").length, 0);
});

test("hidden save while an Ending_Sequence is active", (t) => {
  const h = harness(t, { level: 6 });
  h.setEndingActive(true);
  h.advance(100);
  h.hide();
  assert.deepEqual(lastSeenValues(h), [START_MS, START_MS + 100]);
  assert.equal(h.startsOf("tabTitle").length, 0);
});

test("hidden save with every blocking condition at once", (t) => {
  const h = harness(t, { level: 0, calm: true });
  h.setDialogOpen(true);
  h.setEndingActive(true);
  h.advance(100);
  h.keystroke();
  h.hide();
  assert.deepEqual(lastSeenValues(h), [START_MS, START_MS + 100]);
});

test("a reload reads the lastSeenAt saved at the last hidden transition", (t) => {
  const h = harness(t);
  h.advance(4000);
  h.hide();
  h.advance(60000);
  h.reload();
  assert.equal(h.fw.previousSeenAt, START_MS + 4000);
  assert.equal(h.savesWith("lastSeenAt").at(-1).patch.lastSeenAt, START_MS + 64000);
  assert.equal(h.savedProgress().lastSeenAt, START_MS + 64000);
});

// ---- failing and throwing saves (R5.8, R9.12) -------------------------------

test("a failing store save keeps the Fourth_Wall running with the same Previous_Seen_At", (t) => {
  const h = harness(t, { level: 2, stored: { lastSeenAt: EARLIER_MS }, failSaves: true });
  assert.equal(h.records.saves[0].ok, false);
  assert.equal(h.fw.previousSeenAt, EARLIER_MS);
  assert.equal(h.savedProgress().lastSeenAt, EARLIER_MS);

  h.advance(500);
  h.hide();
  assert.deepEqual(lastSeenValues(h), [START_MS, START_MS + 500]);
  assert.equal(h.records.saves.at(-1).ok, false);
  // The Tab_Title_Scare still runs after the failed saves.
  assert.equal(h.doc.title, COME_BACK_TITLE);
  h.show();
  assert.equal(h.doc.title, "HalloWin");
  assert.equal(h.fw.previousSeenAt, EARLIER_MS);

  // A later save succeeds once the store works again.
  h.failSaves(false);
  h.advance(500);
  h.hide();
  assert.equal(h.records.saves.at(-1).ok, true);
  assert.equal(h.savedProgress().lastSeenAt, START_MS + 1000);
  assert.equal(h.fw.previousSeenAt, EARLIER_MS);
});

test("an updateProgress that throws keeps the Fourth_Wall running with the same Previous_Seen_At", (t) => {
  const calls = [];
  const h = harness(t, {
    level: 2,
    explorer: true,
    stored: { lastSeenAt: EARLIER_MS },
    install: {
      updateProgress: (patch) => {
        calls.push(patch);
        throw new Error("updateProgress failed");
      },
    },
  });
  assert.deepEqual(calls, [{ lastSeenAt: START_MS }]);
  assert.equal(h.fw.previousSeenAt, EARLIER_MS);

  // The File_Name_Glitch still starts at 3000 ms idle (its save throws too).
  h.advance(3000);
  assert.equal(h.startsOf("fileGlitch").length, 1);
  assert.deepEqual(calls.at(-1), { shownScareIds: ["fileGlitch"] });
  h.advance(400);
  assert.equal(h.endsOf("fileGlitch").length, 1);

  // Hidden transitions still try to save and still run the Tab_Title_Scare.
  h.hide();
  assert.deepEqual(calls.at(-1), { lastSeenAt: START_MS + 3400 });
  assert.equal(h.doc.title, COME_BACK_TITLE);
  h.show();
  h.hide();
  assert.deepEqual(calls.filter((p) => "lastSeenAt" in p).map((p) => p.lastSeenAt),
    [START_MS, START_MS + 3400, START_MS + 3400]);
  assert.equal(h.fw.previousSeenAt, EARLIER_MS);
});

// ---- destroy (R9.8, R9.10) ---------------------------------------------------

test("destroy saves nothing, and nothing is saved after destroy", (t) => {
  const h = harness(t, { level: 4, explorer: true });
  h.advance(1000);
  h.hide();
  h.show();
  const before = h.records.saves.length;
  assert.equal(before, 2);

  h.fw.destroy();
  assert.equal(h.records.saves.length, before);
  assert.equal(h.visibility.subscriberCount(), 0);

  // Later events, timers, and calls are ignored (R9.10).
  h.hide();
  h.show();
  h.hide();
  h.input("pointerdown");
  h.keystroke();
  h.setDialogOpen(true);
  h.setDialogOpen(false);
  h.setCalm(true);
  h.fw.notifyBlockChange();
  h.fw.recordLateNightShown();
  h.advance(60000);
  h.fw.destroy();

  assert.equal(h.records.saves.length, before);
  assert.equal(h.store.saves.length, before);
  assert.equal(h.savedProgress().lastSeenAt, START_MS + 1000);
  assert.deepEqual(h.savedProgress().shownScareIds, []);
  assert.equal(h.records.hooks.length, 0);
  assert.equal(h.pendingTimers(), 0);
});

test("destroy while hidden with the Come_Back_Title set saves nothing", (t) => {
  const h = harness(t, { level: 2 });
  h.hide();
  assert.equal(h.doc.title, COME_BACK_TITLE);
  const before = h.records.saves.length;
  h.fw.destroy();
  assert.equal(h.doc.title, "HalloWin");
  assert.equal(h.records.saves.length, before);
});
