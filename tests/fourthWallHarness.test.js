// Self-test of tests/fourthWallHarness.js: install, a Tab_Title_Scare at
// Chapter_Level 2, the real Scare_Gate typing window, saves (and failing
// saves), the Explorer rows, the Ghost_Cursor path, reload, and cleanup.
import test from "node:test";
import assert from "node:assert/strict";
import { createFourthWallHarness, START_MS } from "./fourthWallHarness.js";
import { fireScare, TYPING_WINDOW_MS } from "../src/game/scares.js";
import { PLAYER_INPUT_EVENTS } from "../src/os/fourthWall.js";
import { COME_BACK_TITLE, GLITCH_NAME } from "../src/game/fourthWallRules.js";

function harness(t, options) {
  const h = createFourthWallHarness(options);
  t.after(h.cleanup);
  return h;
}

test("install: listeners, one lastSeenAt save, no start, real gate installed", (t) => {
  const h = harness(t);
  for (const type of PLAYER_INPUT_EVENTS) assert.equal(h.doc.listenerCount(type), 1, type);
  assert.deepEqual(h.records.saves.map((s) => s.patch), [{ lastSeenAt: START_MS }]);
  assert.equal(h.records.saves[0].ok, true);
  assert.equal(h.savedProgress().lastSeenAt, START_MS);
  assert.equal(h.fw.previousSeenAt, null);
  assert.deepEqual(h.records.starts, []);
  assert.equal(h.gate.canFire(), true);
  const e = h.input("pointerdown");
  assert.equal(e.defaultPrevented, false);
  assert.equal(e.propagationStopped, false);
});

test("tab title: fires at Chapter_Level 2 on hide and restores on show", (t) => {
  const h = harness(t, { level: 2 });
  h.hide();
  assert.equal(h.doc.title, COME_BACK_TITLE);
  assert.equal(h.startsOf("tabTitle").length, 1);
  assert.equal(h.startsOf("tabTitle")[0].state.hidden, true);
  assert.equal(h.startsOf("tabTitle")[0].state.level, 2);
  h.show();
  assert.equal(h.doc.title, "HalloWin");
  assert.equal(h.endsOf("tabTitle").length, 1);
  // The hidden transition saved lastSeenAt again.
  assert.equal(h.savesWith("lastSeenAt").length, 2);
});

test("tab title: no start at Chapter_Level 1", (t) => {
  const h = harness(t, { level: 1 });
  h.hide();
  assert.equal(h.doc.title, "HalloWin");
  assert.equal(h.startsOf("tabTitle").length, 0);
});

test("typing goes through the real gate window", (t) => {
  const h = harness(t, { level: 2 });
  h.keystroke();
  h.advance(TYPING_WINDOW_MS - 1);
  assert.equal(h.gate.isTyping(), true);
  h.hide();
  assert.equal(h.startsOf("tabTitle").length, 0);
  h.show();
  h.advance(1);
  assert.equal(h.gate.isTyping(), false);
  h.hide();
  assert.equal(h.startsOf("tabTitle").length, 1);
});

test("file glitch on real Explorer rows, saved once, survives a reload", (t) => {
  const h = harness(t, { level: 2, explorer: true });
  const row = h.rowOf("note.txt");
  assert.ok(row);
  assert.equal(row.getAttribute("aria-label"), "note.txt, unlocked");
  h.advance(3000);
  const [start] = h.startsOf("fileGlitch");
  assert.ok(start);
  assert.equal(start.nameEl.textContent, GLITCH_NAME);
  assert.deepEqual(h.savesWith("shownScareIds").map((s) => s.patch), [{ shownScareIds: ["fileGlitch"] }]);
  h.advance(400);
  assert.equal(h.endsOf("fileGlitch").length, 1);
  assert.equal(start.nameEl.textContent, h.rowName(start.fileId));

  h.advance(1000);
  h.reload();
  assert.equal(h.records.reloads.length, 1);
  assert.equal(h.fw.previousSeenAt, START_MS);
  assert.equal(h.fw.hasShown("fileGlitch"), true);
  assert.equal(h.session.chapter2Complete, true);
  h.input("pointermove");
  h.advance(3000);
  assert.equal(h.startsOf("fileGlitch").length, 1);
});

test("failing saves are recorded and the Fourth_Wall keeps running", (t) => {
  const h = harness(t, { level: 2, failSaves: true });
  assert.equal(h.records.saves[0].ok, false);
  h.hide();
  assert.equal(h.records.saves.at(-1).ok, false);
  assert.equal(h.startsOf("tabTitle").length, 1);
  h.failSaves(false);
  h.show();
  h.hide();
  assert.equal(h.records.saves.at(-1).ok, true);
});

test("ghost cursor drifts to the Explorer_Icon and opens note.txt", (t) => {
  const h = harness(t, { level: 4 });
  h.advance(20000);
  const [start] = h.startsOf("ghostCursor");
  assert.ok(start);
  assert.equal(start.el.getAttribute("aria-hidden"), "true");
  assert.ok(h.ghostElement());
  h.advance(2000 + 500);
  assert.equal(h.ghostElement(), null);
  assert.deepEqual(h.records.opens.map((o) => o.fileId), ["note.txt"]);
  assert.deepEqual(h.ghostPosition(), null);
  assert.equal(h.hooksOf("onGhostCursorOpened").length, 1);
  assert.deepEqual(h.savesWith("shownScareIds").map((s) => s.patch), [{ shownScareIds: ["ghostCursor"] }]);
});

test("cleanup clears the gate, the registry, and every timer", () => {
  const h = createFourthWallHarness({ level: 2 });
  h.cleanup();
  assert.equal(h.pendingTimers(), 0);
  assert.equal(fireScare("tabTitle"), false);
  h.hide();
  assert.equal(h.startsOf("tabTitle").length, 0);
});
