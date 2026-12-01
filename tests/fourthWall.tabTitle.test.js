// Unit tests for the Tab_Title_Scare of src/os/fourthWall.js (Requirement 2),
// on the shared harness tests/fourthWallHarness.js.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createFourthWallHarness } from "./fourthWallHarness.js";
import { fireScare, TYPING_WINDOW_MS } from "../src/game/scares.js";
import { TAB_TITLE_SCARE_NAME } from "../src/os/fourthWall.js";
import { COME_BACK_TITLE } from "../src/game/fourthWallRules.js";

const ORIGINAL = "Searching for the Developer That Doesn't Exist";

function harness(t, options = {}) {
  const h = createFourthWallHarness({ title: ORIGINAL, ...options });
  t.after(h.cleanup);
  return h;
}

// Patches the Fourth_Wall saved, without the lastSeenAt-only ones.
function nonLastSeenSaves(h) {
  return h.records.saves.filter((s) => Object.keys(s.patch).some((k) => k !== "lastSeenAt"));
}

test("the registry name is tabTitle and the Come_Back_Title is exact", () => {
  assert.equal(TAB_TITLE_SCARE_NAME, "tabTitle");
  assert.equal(COME_BACK_TITLE, "come back...");
});

test("R2.1, R2.2: hidden at Chapter_Level 2 sets \"come back...\"", (t) => {
  const h = harness(t, { level: 2 });
  assert.equal(h.doc.title, ORIGINAL);
  h.hide();
  assert.equal(h.doc.title, "come back...");
  const starts = h.startsOf("tabTitle");
  assert.equal(starts.length, 1);
  assert.equal(starts[0].state.hidden, true);
  assert.equal(starts[0].state.level, 2);
});

test("R2.1: a higher Chapter_Level also sets the Come_Back_Title", (t) => {
  const h = harness(t, { level: 6 });
  h.hide();
  assert.equal(h.doc.title, COME_BACK_TITLE);
});

test("R2.4: no title change at Chapter_Level 1 (or 0)", (t) => {
  for (const level of [0, 1]) {
    const h = createFourthWallHarness({ title: ORIGINAL, level });
    t.after(h.cleanup);
    h.hide();
    assert.equal(h.doc.title, ORIGINAL, `level ${level}`);
    h.show();
    assert.equal(h.doc.title, ORIGINAL, `level ${level}`);
    assert.deepEqual(h.records.titles, [], `level ${level}`);
    h.cleanup();
  }
});

test("R2.1: reaching Chapter_Level 2 later enables the scare on the next hide", (t) => {
  const h = harness(t, { level: 1 });
  h.hide();
  h.show();
  assert.equal(h.startsOf("tabTitle").length, 0);
  h.setLevel(2);
  h.hide();
  assert.equal(h.doc.title, COME_BACK_TITLE);
});

test("R2.3: the title is restored inside the same visibility handler", (t) => {
  const h = harness(t, { level: 2 });
  h.hide();
  // A subscriber added after install runs after the Fourth_Wall's handler in
  // the same dispatch, before any timer can run.
  const seen = [];
  const unsubscribe = h.visibility.subscribe((hidden) => {
    if (!hidden) seen.push(h.doc.title);
  });
  t.after(unsubscribe);
  const timeBefore = h.now();
  h.show();
  assert.deepEqual(seen, [ORIGINAL]);
  assert.equal(h.doc.title, ORIGINAL);
  const [end] = h.endsOf("tabTitle");
  assert.equal(end.t, timeBefore);
  assert.equal(end.title, ORIGINAL);
});

test("R2.7: destroy while hidden restores the Original_Title", (t) => {
  const h = harness(t, { level: 2 });
  h.hide();
  assert.equal(h.doc.title, COME_BACK_TITLE);
  h.fw.destroy();
  assert.equal(h.doc.title, ORIGINAL);
  // Nothing changes the title after destroy.
  h.show();
  h.hide();
  assert.equal(h.doc.title, ORIGINAL);
  assert.equal(h.startsOf("tabTitle").length, 1);
});

test("R2.7: \"Reset game\" while hidden restores the Original_Title", (t) => {
  const h = harness(t, { level: 2 });
  h.hide();
  h.resetGame();
  assert.equal(h.doc.title, ORIGINAL);
  assert.equal(h.endsOf("tabTitle").length, 1);
});

test("R2.7: destroy without the Come_Back_Title writes no title", (t) => {
  const h = harness(t, { level: 2 });
  h.fw.destroy();
  assert.deepEqual(h.records.titles, []);
  assert.equal(h.doc.title, ORIGINAL);
});

test("R2.6: Calm_Mode turning on while hidden restores at once", (t) => {
  const h = harness(t, { level: 2 });
  h.hide();
  assert.equal(h.doc.title, COME_BACK_TITLE);
  h.setCalm(true);
  assert.equal(h.doc.title, ORIGINAL);
  assert.equal(h.visibility.isHidden(), true);
  // Becoming visible afterwards writes nothing more.
  const writes = h.records.titles.length;
  h.show();
  assert.equal(h.doc.title, ORIGINAL);
  assert.equal(h.records.titles.length, writes);
});

test("R2.6: Calm_Mode turning off does not set the Come_Back_Title", (t) => {
  const h = harness(t, { level: 2, calm: true });
  h.hide();
  h.setCalm(false);
  assert.equal(h.doc.title, ORIGINAL);
  assert.equal(h.startsOf("tabTitle").length, 0);
});

test("R2.5: a second hide keeps the stored Original_Title", (t) => {
  const h = harness(t, { level: 2 });
  h.hide();
  h.hide(); // hidden again while the Come_Back_Title is set
  assert.equal(h.doc.title, COME_BACK_TITLE);
  h.show();
  assert.equal(h.doc.title, ORIGINAL);
});

test("R2.8: the scare repeats on every later hidden transition", (t) => {
  const h = harness(t, { level: 2 });
  for (let i = 0; i < 3; i++) {
    h.hide();
    assert.equal(h.doc.title, COME_BACK_TITLE, `hide ${i}`);
    h.advance(1000);
    h.show();
    assert.equal(h.doc.title, ORIGINAL, `show ${i}`);
  }
  assert.equal(h.startsOf("tabTitle").length, 3);
  assert.equal(h.endsOf("tabTitle").length, 3);
});

test("R2.3: an Original_Title changed while visible is the one restored", (t) => {
  const h = harness(t, { level: 2 });
  h.hide();
  h.show();
  h.doc.title = "Other title";
  h.hide();
  h.show();
  assert.equal(h.doc.title, "Other title");
});

test("R2.9: records nothing in shownScareIds and saves nothing", (t) => {
  const h = harness(t, { level: 2 });
  h.hide();
  h.show();
  h.hide();
  h.setCalm(true);
  h.fw.destroy();
  // Only the lastSeenAt saves of install and the two hidden transitions.
  assert.equal(h.records.saves.length, 3);
  assert.deepEqual(nonLastSeenSaves(h), []);
  assert.deepEqual(h.savesWith("shownScareIds"), []);
  assert.deepEqual(h.savedProgress().shownScareIds, []);
  assert.equal(h.fw.hasShown("tabTitle"), true); // destroyed: always true
});

test("R2.9: hasShown never reports tabTitle on a live Fourth_Wall", (t) => {
  const h = harness(t, { level: 2 });
  h.hide();
  assert.equal(h.fw.hasShown("tabTitle"), false);
});

test("R2.10: no announcement through the Live_Region", (t) => {
  const h = harness(t, { level: 2 });
  const live = h.doc.createElement("div");
  live.id = "live-region";
  h.doc.body.append(live);
  h.hide();
  h.show();
  h.hide();
  h.setCalm(true);
  assert.equal(live.textContent, "");
  // The shell neither imports the Live_Region helper nor calls announce.
  const src = readFileSync(new URL("../src/os/fourthWall.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /liveRegion/);
  assert.doesNotMatch(src, /live-region/);
  assert.doesNotMatch(src, /\bannounce\s*\(/);
});

test("R1.2: blocked under Calm_Mode", (t) => {
  const h = harness(t, { level: 2, calm: true });
  h.hide();
  assert.equal(h.doc.title, ORIGINAL);
  assert.equal(h.startsOf("tabTitle").length, 0);
});

test("R1.3: a keystroke 2999 ms earlier blocks, 3000 ms earlier allows", (t) => {
  assert.equal(TYPING_WINDOW_MS, 3000);
  const h = harness(t, { level: 2 });
  h.keystroke();
  h.advance(2999);
  h.hide();
  assert.equal(h.doc.title, ORIGINAL);
  assert.equal(h.startsOf("tabTitle").length, 0);
  h.show();
  h.advance(1);
  h.hide();
  assert.equal(h.doc.title, COME_BACK_TITLE);
  assert.equal(h.startsOf("tabTitle").length, 1);
});

test("R1.4: blocked while a Desktop_Dialog is open", (t) => {
  const h = harness(t, { level: 2 });
  h.setDialogOpen(true);
  h.hide();
  assert.equal(h.doc.title, ORIGINAL);
  h.show();
  h.setDialogOpen(false);
  h.hide();
  assert.equal(h.doc.title, COME_BACK_TITLE);
});

test("R1.5: blocked while an Ending_Sequence is active", (t) => {
  const h = harness(t, { level: 2 });
  h.setEndingActive(true);
  h.hide();
  assert.equal(h.doc.title, ORIGINAL);
  assert.equal(h.startsOf("tabTitle").length, 0);
});

test("R1.6: the effect drops a gate-allowed start while the block holds", (t) => {
  const h = harness(t, { level: 2 });
  h.setDialogOpen(true);
  assert.equal(fireScare("tabTitle"), true); // the gate allowed it
  assert.equal(h.doc.title, ORIGINAL);
  assert.deepEqual(h.records.titles, []);
  h.setDialogOpen(false);
  h.setEndingActive(true);
  assert.equal(fireScare("tabTitle"), true);
  assert.equal(h.doc.title, ORIGINAL);
  assert.deepEqual(nonLastSeenSaves(h), []);
});
