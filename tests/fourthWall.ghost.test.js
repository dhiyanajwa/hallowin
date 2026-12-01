// Unit tests of the Ghost_Cursor (src/os/fourthWall.js) on the shared
// Fourth_Wall harness: level and idle gates, the element attributes, the drift
// to the Ghost_Target, the Reduced_Motion path, cancels by Player_Input and by
// the Fourth_Wall_Block, and the retry rule.
// Requirements 6.1 to 6.6, 6.8 to 6.13, 6.15, 12.2g.
import test from "node:test";
import assert from "node:assert/strict";
import { createFourthWallHarness, START_MS, centerOf } from "./fourthWallHarness.js";
import { PLAYER_INPUT_EVENTS, GHOST_CLASS } from "../src/os/fourthWall.js";
import {
  GHOST_IDLE_MS,
  DRIFT_TIME_MS,
  GHOST_PAUSE_MS,
  REDUCED_WAIT_MS,
  ghostStartPoint,
} from "../src/game/fourthWallRules.js";

// Work_Area of the harness viewport (1280 x 800) minus the 48 px Taskbar.
const WORK_AREA = { width: 1280, height: 800 - 48 };

// Ghost start time when nothing resets the idle timer after install.
const T0 = START_MS + GHOST_IDLE_MS;

function harness(t, options) {
  const h = createFourthWallHarness(options);
  t.after(h.cleanup);
  return h;
}

// Level 4 with fileGlitch already shown, so an open Explorer adds no glitch save.
function ghostHarness(t, options = {}) {
  return harness(t, {
    level: 4,
    ...options,
    stored: { shownScareIds: ["fileGlitch"], ...(options.stored || {}) },
  });
}

// Nothing of a completed attempt happened: no open, no Scare_Id save, no hook.
function assertNothingOpened(h) {
  assert.deepEqual(h.records.opens, []);
  assert.deepEqual(h.savesWith("shownScareIds"), []);
  assert.deepEqual(h.hooksOf("onGhostCursorOpened"), []);
  assert.equal(h.fw.hasShown("ghostCursor"), false);
}

// Starts a ghost after a full Ghost_Idle_Time from now and returns its record.
function startGhost(h) {
  const before = h.startsOf("ghostCursor").length;
  h.advance(GHOST_IDLE_MS);
  const starts = h.startsOf("ghostCursor");
  assert.equal(starts.length, before + 1, "a Ghost_Attempt starts");
  return starts.at(-1);
}

// ---- R6.1: level and idle gates -------------------------------------------

test("no attempt below Chapter_Level 4, however long the idle", (t) => {
  for (const level of [0, 1, 2, 3]) {
    const h = createFourthWallHarness({ level });
    t.after(h.cleanup);
    h.advance(GHOST_IDLE_MS * 4);
    assert.deepEqual(h.startsOf("ghostCursor"), [], `level ${level}`);
    assert.equal(h.ghostElement(), null);
    assert.deepEqual(h.records.opens, []);
  }
});

test("no attempt before 20,000 ms of idle; an attempt at exactly 20,000 ms", (t) => {
  const h = ghostHarness(t);
  h.advance(GHOST_IDLE_MS - 1);
  assert.deepEqual(h.startsOf("ghostCursor"), []);
  h.advance(1);
  const [start] = h.startsOf("ghostCursor");
  assert.ok(start);
  assert.equal(start.t, T0);
});

test("a Player_Input restarts the full 20,000 ms idle", (t) => {
  const h = ghostHarness(t);
  h.advance(10000);
  h.input("pointermove");
  h.advance(GHOST_IDLE_MS - 1);
  assert.deepEqual(h.startsOf("ghostCursor"), []);
  h.advance(1);
  assert.equal(h.startsOf("ghostCursor").length, 1);
  assert.equal(h.startsOf("ghostCursor")[0].t, START_MS + 10000 + GHOST_IDLE_MS);
});

// ---- R6.2, R6.13: element attributes ---------------------------------------

test("element: class, aria-hidden, no tab stop, pointer-events none, no cursor style", (t) => {
  const h = ghostHarness(t);
  const { el } = startGhost(h);
  assert.equal(h.ghostElement(), el);
  assert.equal(el.parentNode, h.root);
  assert.equal(el.classList.contains(GHOST_CLASS), true);
  assert.equal(GHOST_CLASS, "fourth-wall__ghost");
  assert.equal(el.getAttribute("aria-hidden"), "true");
  assert.equal(el.getAttribute("tabindex"), null);
  assert.ok(el.tabIndex < 0, "not a tab stop");
  assert.equal(el.getAttribute("focusable"), "false");
  assert.equal(el.style.getPropertyValue("pointer-events"), "none");
  assert.equal(el.style.getPropertyValue("cursor"), undefined);
  assert.equal(el.getAttribute("style"), null);
  // No focus moved, no cursor value on the page root.
  assert.equal(h.doc.activeElement, null);
  assert.equal(h.doc.documentElement.style.getPropertyValue("cursor"), undefined);
  assert.equal(h.doc.body.style.getPropertyValue("cursor"), undefined);
  assert.equal(h.root.style.getPropertyValue("cursor"), undefined);
});

// ---- R6.3, R6.4, R6.6: drift and open ----------------------------------------

test("drift to the note.txt row center while Explorer_Visible, open at 2000 + 500 ms", (t) => {
  const h = ghostHarness(t, { explorer: true, random: () => 0.3 });
  const row = h.rowOf("note.txt");
  assert.ok(row);
  const target = centerOf(row);
  const start = startGhost(h);
  assert.equal(start.t, T0);
  // Starts on the Work_Area edge from the Random_Source.
  assert.deepEqual(start.at, ghostStartPoint(0.3, WORK_AREA));
  assert.notDeepEqual(start.at, target);
  // The next step sets the target; the CSS transition draws the drift.
  assert.deepEqual(h.ghostPosition(), target);

  h.advance(DRIFT_TIME_MS + GHOST_PAUSE_MS - 1);
  assert.ok(h.ghostElement(), "still on screen during the pause");
  assert.deepEqual(h.records.opens, []);
  h.advance(1);
  assert.deepEqual(h.records.opens.map((o) => [o.fileId, o.t]), [["note.txt", T0 + 2500]]);
  assert.equal(h.records.opens[0].ghostPresent, false, "element removed before openFile");
  assert.equal(h.ghostElement(), null);
  assert.equal(h.hooksOf("onGhostCursorOpened").length, 1);
  assert.deepEqual(h.savesWith("shownScareIds").map((s) => s.patch), [{ shownScareIds: ["ghostCursor"] }]);
  assert.equal(h.fw.hasShown("ghostCursor"), true);
  assert.deepEqual(h.savedProgress().shownScareIds, ["fileGlitch", "ghostCursor"]);

  // Once only: no second attempt, open, hook, or save.
  h.input("pointermove");
  h.advance(GHOST_IDLE_MS * 3);
  assert.equal(h.startsOf("ghostCursor").length, 1);
  assert.equal(h.records.opens.length, 1);
  assert.equal(h.hooksOf("onGhostCursorOpened").length, 1);
  assert.equal(h.savesWith("shownScareIds").length, 1);
});

test("drift to the Explorer_Icon center with the Explorer closed", (t) => {
  const h = ghostHarness(t, { random: () => 0.6 });
  const target = centerOf(h.explorerIcon);
  const start = startGhost(h);
  assert.deepEqual(start.at, ghostStartPoint(0.6, WORK_AREA));
  assert.deepEqual(h.ghostPosition(), target);
  h.advance(DRIFT_TIME_MS + GHOST_PAUSE_MS);
  assert.deepEqual(h.records.opens.map((o) => [o.fileId, o.t]), [["note.txt", T0 + 2500]]);
  assert.equal(h.hooksOf("onGhostCursorOpened").length, 1);
  assert.deepEqual(h.savesWith("shownScareIds").map((s) => s.patch), [{ shownScareIds: ["ghostCursor"] }]);
});

test("drift to the Explorer_Icon center with the Explorer minimized", (t) => {
  const h = ghostHarness(t, { explorer: true });
  h.minimizeExplorer();
  startGhost(h);
  assert.deepEqual(h.ghostPosition(), centerOf(h.explorerIcon));
  assert.notDeepEqual(h.ghostPosition(), centerOf(h.rowOf("note.txt")));
});

// ---- R6.5: Reduced_Motion ------------------------------------------------------

test("Reduced_Motion: at the target center with no movement, open at 1000 ms", (t) => {
  const h = ghostHarness(t, { explorer: true, reducedMotion: true, random: () => 0.3 });
  const target = centerOf(h.rowOf("note.txt"));
  const start = startGhost(h);
  assert.deepEqual(start.at, target);
  assert.deepEqual(h.ghostPosition(), target);
  assert.deepEqual(h.clock.pendingTimes(), [T0 + REDUCED_WAIT_MS]);

  h.advance(REDUCED_WAIT_MS - 1);
  assert.deepEqual(h.ghostPosition(), target, "no movement");
  assert.deepEqual(h.records.opens, []);
  h.advance(1);
  assert.deepEqual(h.records.opens.map((o) => [o.fileId, o.t]), [["note.txt", T0 + 1000]]);
  assert.equal(h.ghostElement(), null);
  assert.equal(h.hooksOf("onGhostCursorOpened").length, 1);
  assert.deepEqual(h.savesWith("shownScareIds").map((s) => s.patch), [{ shownScareIds: ["ghostCursor"] }]);
});

// ---- R6.8, R6.10: cancel on each Player_Input kind ----------------------------

// Checks a cancel inside the input handler: the end record comes before the
// input record, the element is gone, only the two fresh idle timers remain.
function assertCancelledByInput(h, el, type) {
  const at = h.now();
  h.input(type);
  assert.equal(h.ghostElement(), null, `${type}: element removed`);
  assert.equal(el.parentNode, null);
  const [end] = h.endsOf("ghostCursor");
  assert.ok(end, `${type}: one end`);
  assert.equal(end.t, at);
  assert.ok(end.seq < h.records.inputs.at(-1).seq, `${type}: ended inside the handler`);
  // Every attempt timer cleared; only the re-armed glitch and ghost idle timers.
  assert.deepEqual(h.clock.pendingTimes(), [at + 3000, at + GHOST_IDLE_MS]);
  // Nothing opens later from this attempt.
  h.advance(DRIFT_TIME_MS + GHOST_PAUSE_MS + REDUCED_WAIT_MS);
  assertNothingOpened(h);
  assert.equal(h.records.saves.length, 1, `${type}: only the install-time lastSeenAt save`);
}

for (const type of PLAYER_INPUT_EVENTS) {
  test(`cancel by ${type} during the drift`, (t) => {
    const h = ghostHarness(t);
    const { el } = startGhost(h);
    h.advance(DRIFT_TIME_MS / 2);
    assert.ok(h.ghostElement());
    assertCancelledByInput(h, el, type);
  });

  test(`cancel by ${type} during the pause`, (t) => {
    const h = ghostHarness(t);
    const { el } = startGhost(h);
    h.advance(DRIFT_TIME_MS);
    assert.deepEqual(h.clock.pendingTimes(), [T0 + DRIFT_TIME_MS + GHOST_PAUSE_MS], "in the pause");
    h.advance(GHOST_PAUSE_MS / 2);
    assert.ok(h.ghostElement());
    assertCancelledByInput(h, el, type);
  });
}

test("cancel by Player_Input during the Reduced_Wait", (t) => {
  const h = ghostHarness(t, { reducedMotion: true });
  const { el } = startGhost(h);
  h.advance(REDUCED_WAIT_MS - 1);
  assertCancelledByInput(h, el, "keydown");
});

// ---- R6.11, R6.12, R6.15: retry and count ----------------------------------------

test("one retry after a new full 20,000 ms idle; no third attempt after two cancels", (t) => {
  const h = ghostHarness(t);
  startGhost(h);
  h.advance(500);
  h.input("pointerdown"); // first cancel
  const cancelAt = h.now();

  h.advance(GHOST_IDLE_MS - 1);
  assert.equal(h.startsOf("ghostCursor").length, 1, "no retry before a full idle");
  h.advance(1);
  assert.equal(h.startsOf("ghostCursor").length, 2, "the retry");
  assert.equal(h.startsOf("ghostCursor")[1].t, cancelAt + GHOST_IDLE_MS);

  h.advance(2200); // in the pause
  h.input("wheel"); // second cancel
  assert.equal(h.ghostElement(), null);

  h.advance(GHOST_IDLE_MS * 3);
  h.input("mousemove");
  h.advance(GHOST_IDLE_MS * 3);
  assert.equal(h.startsOf("ghostCursor").length, 2, "no third attempt");
  assertNothingOpened(h);
});

test("neither target present: no attempt and no count", (t) => {
  const h = ghostHarness(t, { explorerIcon: false });
  h.advance(GHOST_IDLE_MS * 2);
  assert.deepEqual(h.startsOf("ghostCursor"), []);
  assert.equal(h.ghostElement(), null);
  assertNothingOpened(h);

  // Explorer open but without a note.txt row, and no icon: still nothing.
  h.openExplorer([]);
  h.input("pointermove");
  h.advance(GHOST_IDLE_MS);
  assert.deepEqual(h.startsOf("ghostCursor"), []);
  h.closeExplorer();

  // The empty runs counted nothing: two attempts are still allowed.
  h.addExplorerIcon();
  h.input("pointermove");
  startGhost(h);
  h.input("pointermove");
  startGhost(h);
  h.input("pointermove");
  h.advance(GHOST_IDLE_MS * 2);
  assert.equal(h.startsOf("ghostCursor").length, 2);
});

// ---- R6.9, R6.10: the Fourth_Wall_Block --------------------------------------------

for (const [label, setBlock] of [
  ["a Desktop_Dialog opens", (h, on, o) => h.setDialogOpen(on, o)],
  ["an Ending_Sequence starts", (h, on, o) => h.setEndingActive(on, o)],
]) {
  test(`notifyBlockChange when ${label}: removed in the same call, one cancelled attempt`, (t) => {
    const h = ghostHarness(t);
    const { el } = startGhost(h);
    h.advance(DRIFT_TIME_MS + 100); // in the pause
    assert.ok(h.ghostElement());
    const at = h.now();
    setBlock(h, true);
    assert.equal(h.ghostElement(), null);
    assert.equal(el.parentNode, null);
    assert.equal(h.endsOf("ghostCursor").length, 1);
    assert.equal(h.endsOf("ghostCursor")[0].t, at);
    assert.equal(h.pendingTimers(), 0, "attempt and idle timers cleared");
    h.advance(GHOST_IDLE_MS * 2);
    assertNothingOpened(h);
    assert.equal(h.startsOf("ghostCursor").length, 1, "no attempt while blocked");

    // Unblock: Idle_Reset, then the one retry; a second cancel ends the attempts.
    setBlock(h, false);
    startGhost(h);
    h.input("keydown");
    h.advance(GHOST_IDLE_MS * 2);
    assert.equal(h.startsOf("ghostCursor").length, 2, "only one retry after the block cancel");
    assertNothingOpened(h);
  });
}

test("a drift timer that finds isBlocked() true ends the attempt the same way", (t) => {
  const h = ghostHarness(t);
  const { el } = startGhost(h);
  h.advance(1000);
  h.setDialogOpen(true, { notify: false }); // missed notification
  assert.ok(h.ghostElement(), "still shown until a timer re-checks");
  h.advance(DRIFT_TIME_MS - 1000);
  assert.equal(h.ghostElement(), null);
  assert.equal(el.parentNode, null);
  assert.equal(h.endsOf("ghostCursor").length, 1);
  assert.equal(h.endsOf("ghostCursor")[0].t, T0 + DRIFT_TIME_MS);
  assert.equal(h.pendingTimers(), 0, "pause timer never started");
  h.advance(GHOST_PAUSE_MS * 4);
  assertNothingOpened(h);

  // Counted once: one retry is left, then none.
  h.setDialogOpen(false, { notify: false });
  h.input("pointermove");
  startGhost(h);
  h.input("pointermove");
  h.advance(GHOST_IDLE_MS * 2);
  assert.equal(h.startsOf("ghostCursor").length, 2);
  assertNothingOpened(h);
});
