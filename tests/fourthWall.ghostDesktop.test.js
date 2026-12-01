// Ghost_Cursor on a real Desktop (task 7.9): every Desktop_Dialog kind and
// every Ending_Sequence ends a running Ghost_Attempt in the same call, opens
// no window, and counts one cancelled attempt; a completed attempt opens
// note.txt through the Desktop's openFile with its existing window and focus
// rules.
// _Requirements: 6.9, 6.10, 6.16, 10.5, 12.2g_
//
// Setup: a real Desktop with `fourthWall: true` and a real Atmosphere, wired as
// in src/main.js (Scare_Gate, isTyping, ending toasts, atmosphere.cancel() on an
// ending choice). setTimeout, setInterval, and Date are mocked; time moves in
// 1 ms ticks, because mock.timers.tick(n) moves Date to the end of the tick
// before it runs callbacks, so a timer set inside a callback would start late.
//
// "Its timers": every setTimeout call made from src/os/fourthWall.js is
// tracked (by call stack) until it fires or is cleared. While a Ghost_Attempt
// runs with no Explorer open, the only pending Fourth_Wall timers are the
// attempt's own (both idle timers already fired), so "no pending Fourth_Wall
// timer" right after the call means the attempt's timers were cleared.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { mountDesktop } from "../src/os/desktop.js";
import { installAtmosphere } from "../src/os/atmosphere.js";
import { GHOST_CLASS } from "../src/os/fourthWall.js";
import { createScareGate, setScareGate, clearScares } from "../src/game/scares.js";
import { isCalmMode, onCalmModeChange, applyCalmMode } from "../src/os/controls.js";
import { defaultProgress } from "../src/game/progress.js";
import { GHOST_IDLE_MS, DRIFT_TIME_MS, GHOST_PAUSE_MS } from "../src/game/fourthWallRules.js";
import { CHOICE_SEND, CHOICE_CLOSE, MIRA_TITLE } from "../src/game/ending.js";
import { makeDoc } from "./fakeDom.js";

// 2024-10-31 20:00 local time: outside the Late_Night_Window.
const START = new Date(2024, 9, 31, 20, 0, 0).getTime();
const NOTE_WINDOW_ID = "file:note.txt";
const FOURTH_WALL_FILE = /[\\/]src[\\/]os[\\/]fourthWall\.js/;

// Progress at Chapter_Level `level` (chapter1..level complete).
function progressAt(level) {
  const p = defaultProgress();
  p.tutorialComplete = true;
  for (let i = 1; i <= 6; i++) p[`chapter${i}Complete`] = i <= level;
  return p;
}

// ---- Timer tracking -----------------------------------------------------------------

// Wraps the mocked setTimeout/clearTimeout to keep the pending timers that
// src/os/fourthWall.js started. Returns { pending, restore }.
function trackFourthWallTimers() {
  const mockedSet = globalThis.setTimeout;
  const mockedClear = globalThis.clearTimeout;
  const pending = new Map(); // id -> ms
  globalThis.setTimeout = function (fn, ms, ...args) {
    const fromFourthWall = FOURTH_WALL_FILE.test(new Error().stack || "");
    let id = null;
    const run = (...a) => {
      pending.delete(id);
      return fn(...a);
    };
    id = mockedSet(run, ms, ...args);
    if (fromFourthWall) pending.set(id, ms);
    return id;
  };
  globalThis.clearTimeout = function (id) {
    pending.delete(id);
    return mockedClear(id);
  };
  return {
    pending,
    restore() {
      globalThis.setTimeout = mockedSet;
      globalThis.clearTimeout = mockedClear;
    },
  };
}

// ---- Fixture: a real Desktop wired as in src/main.js ---------------------------------

function mountGame(t, { level }) {
  mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: START });
  const timers = trackFourthWallTimers();
  const prevDocument = globalThis.document;
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  doc.defaultView = { innerWidth: 1280, innerHeight: 720 };
  doc.visibilityState = "visible";
  globalThis.document = doc; // controls.js applies Calm_Mode to the global document

  const f = { doc, timers, stored: progressAt(level), ghostHooks: [] };
  const gate = createScareGate({ now: () => Date.now(), isCalmMode });
  setScareGate(gate);
  doc.addEventListener("keydown", () => gate.noteKeystroke()); // as src/main.js

  const root = doc.createElement("div");
  doc.body.append(root);
  let atmosphere = null;
  const desktop = mountDesktop(root, {
    doc,
    now: () => Date.now(),
    progress: structuredClone(f.stored),
    loadProgress: () => structuredClone(f.stored),
    saveProgress: (p) => {
      f.stored = structuredClone(p);
    },
    runner: { status: "ready", run: () => Promise.resolve({ stdout: "" }), restart: () => Promise.resolve() },
    playSuccessChime: () => {},
    screen: () => ({ width: 1280, height: 720 }),
    announce: () => {},
    noteKeystroke: () => gate.noteKeystroke(),
    showSignInToast: (o) => atmosphere && atmosphere.showSignIn(o),
    showMiraToast: (o) => atmosphere && atmosphere.showMiraToast(o),
    onEndingChosen: () => {
      if (atmosphere) atmosphere.cancel();
    },
    fourthWall: true,
    isTyping: () => gate.isTyping(),
    requestLateNightMessage: () => atmosphere && atmosphere.requestLateNightMessage(),
    onCameBack: () => {},
    onGhostCursorOpened: () => f.ghostHooks.push(Date.now()),
  });
  atmosphere = installAtmosphere({
    dimEl: desktop.dimEl,
    toastHost: desktop.toastHost,
    announce: () => {},
    doc,
    onCalmModeChange,
    playSound: () => {},
    onLateNightShown: () => desktop.recordLateNightShown(),
    isLateNightBlocked: () => desktop.isLateNightBlocked(),
  });
  // The fake DOM has no layout: give the Explorer_Icon (the Ghost_Target) a box.
  const icon = desktop.element.querySelector('.desktop-icon[data-app-id="explorer"]');
  assert.ok(icon, "the Desktop has an Explorer_Icon");
  icon.getBoundingClientRect = () => ({ left: 16, top: 16, width: 72, height: 80, right: 88, bottom: 96 });

  Object.assign(f, { gate, desktop, atmosphere });
  t.after(() => {
    try {
      atmosphere.destroy(); // src/main.js destroys the Atmosphere before the Desktop
      desktop.destroy();
    } finally {
      clearScares();
      applyCalmMode(false);
      timers.restore();
      mock.timers.reset();
      globalThis.document = prevDocument;
    }
  });
  return f;
}

// ---- Time and queries ---------------------------------------------------------------

function advance(ms) {
  for (let i = 0; i < ms; i++) mock.timers.tick(1);
}

// Ticks 1 ms at a time until pred() holds; fails after `max` ms.
function advanceUntil(pred, max, what) {
  for (let i = 0; i < max && !pred(); i++) mock.timers.tick(1);
  assert.ok(pred(), `${what} within ${max} ms`);
}

const ghostEl = (f) => f.desktop.element.children.find((el) => el.classList.contains(GHOST_CLASS)) || null;
const fourthWallTimers = (f) => f.timers.pending.size;
const windowIds = (f) => Object.keys(f.desktop.wm.getState().windows).sort();
const hasClass = (name) => (e) => (e.className || "").split(/\s+/).includes(name);
const findIn = (f, name) => f.desktop.element.find(hasClass(name)) || null;
const savedScareIds = (f) => (Array.isArray(f.stored.shownScareIds) ? f.stored.shownScareIds : []);

function dialogTitle(f) {
  const el = f.desktop.dialogLayer.querySelector(".unlock-dialog__title");
  return el ? el.textContent : null;
}

// A Player_Input on the document (an Idle_Reset; ends a running attempt).
function input(f) {
  f.doc.dispatch("pointermove", { type: "pointermove", clientX: 400, clientY: 300 });
}

// Escape on the open Unlock_Dialog. The fake DOM bubbles element events only
// up to <body>, so this is not a Player_Input on the document.
function escapeDialog(f) {
  const dialog = f.desktop.dialogLayer.querySelector(".unlock-dialog");
  assert.ok(dialog, "an Unlock_Dialog is open");
  dialog.dispatch("keydown", { key: "Escape" });
  assert.equal(dialog.parentNode, null, "the dialog closed");
}

function choose(f, choice) {
  const label = choice === "A" ? CHOICE_SEND : CHOICE_CLOSE;
  const btn = f.desktop.dialogLayer.querySelectorAll("button.unlock-dialog__choice")
    .find((b) => b.textContent === label);
  assert.ok(btn, `the "${label}" button exists`);
  btn.dispatch("click");
}

// ---- Shared checks -------------------------------------------------------------------

// The first Ghost_Attempt: due GHOST_IDLE_MS after the install-time Idle_Reset,
// then 100 ms into the drift.
function ghostOnScreen(f) {
  advance(GHOST_IDLE_MS);
  assert.ok(ghostEl(f), "the Ghost_Cursor_Element is on screen");
  advance(100);
  assert.ok(ghostEl(f), "the Ghost_Cursor_Element is still drifting");
  assert.ok(fourthWallTimers(f) > 0, "the attempt has pending timers");
}

// `action` turns the Fourth_Wall_Block true while the element is on screen:
// in that same call the element and every attempt timer are gone, and no
// window opened.
function assertEndsInSameCall(f, action) {
  const before = windowIds(f);
  action();
  assert.equal(ghostEl(f), null, "the element is removed in the same call");
  assert.equal(fourthWallTimers(f), 0, "every attempt timer is cleared in the same call");
  assert.deepEqual(windowIds(f), before, "no window opened");
}

// Later, the ended attempt never opens note.txt, fires no hook, records nothing.
function assertAttemptStaysEnded(f) {
  advance(DRIFT_TIME_MS + GHOST_PAUSE_MS + 1000);
  assert.equal(ghostEl(f), null);
  assert.equal(f.desktop.wm.getState().windows[NOTE_WINDOW_ID], undefined, "note.txt did not open");
  assert.deepEqual(f.ghostHooks, [], "onGhostCursorOpened did not fire");
  assert.equal(savedScareIds(f).includes("ghostCursor"), false, "ghostCursor is not recorded");
}

// One cancelled attempt was counted: once the block is false again (`release`
// is the Idle_Reset moment), exactly one retry starts after a new full
// GHOST_IDLE_MS; after a second cancel (a Player_Input) none starts again.
function assertOneCancelCounted(f, release) {
  release();
  assert.equal(ghostEl(f), null);
  advance(GHOST_IDLE_MS - 1);
  assert.equal(ghostEl(f), null, "no retry before a full Ghost_Idle_Time");
  advance(1);
  assert.ok(ghostEl(f), "the one retry starts after a new full Ghost_Idle_Time");
  advance(100);
  input(f); // the second cancel
  assert.equal(ghostEl(f), null);
  advance(3 * GHOST_IDLE_MS);
  assert.equal(ghostEl(f), null, "no third attempt after two cancels");
  assert.equal(f.desktop.wm.getState().windows[NOTE_WINDOW_ID], undefined);
  assert.deepEqual(f.ghostHooks, []);
}

// ---- Desktop_Dialog kinds that the player can open while the ghost is on screen ----------

const CLOSABLE_DIALOGS = [
  {
    kind: "Puzzle_Dialog",
    level: 4, // door_log.csv is locked with the Chapter 5 puzzle
    open: (f) => f.desktop.openFile("door_log.csv"),
    isOpen: (f) => dialogTitle(f) === "Access Denied" && f.desktop.dialogLayer.querySelector(".puzzle__run") !== null,
  },
  {
    kind: "Not_Available_Dialog",
    level: 4, // trace.exe needs door_log.csv first
    open: (f) => f.desktop.openFile("trace.exe"),
    isOpen: (f) => dialogTitle(f) === "Not available yet",
  },
  {
    kind: "Ending_Choice_Dialog",
    level: 6,
    open: (f) => f.desktop.openFile("send_evidence.exe"),
    isOpen: (f) => dialogTitle(f) === "send_evidence.exe",
  },
];

for (const dialog of CLOSABLE_DIALOGS) {
  test(`opening the ${dialog.kind} ends the Ghost_Attempt in the same call and counts one cancel`, (t) => {
    const f = mountGame(t, { level: dialog.level });
    ghostOnScreen(f);
    assertEndsInSameCall(f, () => dialog.open(f));
    assert.ok(dialog.isOpen(f), `the ${dialog.kind} is open`);
    assertAttemptStaysEnded(f);
    assertOneCancelCounted(f, () => escapeDialog(f));
  });
}

// ---- Ending_Sequences, the Ending_B_Screen, and the Title_Card ----------------------------
//
// An Ending_Sequence starts only from the Ending_Choice_Dialog (phase "choice"),
// and the Ending_B_Screen and the Title_Card open only inside an Ending_Sequence.
// The Fourth_Wall_Block therefore already holds at each of those transitions,
// so no Ghost_Cursor_Element can be on screen when they happen. Each ending
// test puts the ghost on screen before the earliest transition of the
// sequence (opening the Ending_Choice_Dialog), checks it ends there in the same
// call, then checks that no element or attempt timer exists at the choice, at
// the Ending_B_Screen or Title_Card opening, and that the whole sequence
// counted exactly one cancel once the Desktop is given back.

function assertStillBlocked(f, where) {
  assert.equal(ghostEl(f), null, `no Ghost_Cursor_Element at ${where}`);
  assert.equal(fourthWallTimers(f), 0, `no Fourth_Wall timer at ${where}`);
  assert.equal(f.desktop.wm.getState().windows[NOTE_WINDOW_ID], undefined, `note.txt is not open at ${where}`);
}

test("Ending_B: the ghost ends at the Ending_Choice_Dialog; bSignIn and the Ending_B_Screen keep it ended; one cancel counted", (t) => {
  const f = mountGame(t, { level: 6 });
  ghostOnScreen(f);
  assertEndsInSameCall(f, () => f.desktop.openFile("send_evidence.exe"));
  advance(1000);
  choose(f, "B"); // the Ending_Sequence starts (bSignIn)
  assertStillBlocked(f, "the start of Ending_B");
  advanceUntil(() => findIn(f, "ending-b") !== null, 20_000, "the Ending_B_Screen opens");
  assertStillBlocked(f, "the Ending_B_Screen opening");
  advance(GHOST_IDLE_MS + 1000); // idle time inside the sequence starts nothing
  assertStillBlocked(f, "the Ending_B_Screen");
  assert.deepEqual(f.ghostHooks, []);
  assertOneCancelCounted(f, () => {
    findIn(f, "ending-b__retry").dispatch("click"); // "Try again": phase idle
    assert.equal(findIn(f, "ending-b"), null);
  });
});

test("Ending_A: the ghost ends at the Ending_Choice_Dialog; aTyping to the Title_Card keep it ended; one cancel counted", (t) => {
  const f = mountGame(t, { level: 6 });
  ghostOnScreen(f);
  assertEndsInSameCall(f, () => f.desktop.openFile("send_evidence.exe"));
  advance(1000);
  choose(f, "A"); // the Ending_Sequence starts (aTyping)
  assertStillBlocked(f, "the start of Ending_A");
  // The Typing_Shortcut: a click on the letter shows it in full.
  const mira = f.desktop.element.querySelector(`div.window[data-window-id="file:${MIRA_TITLE}"]`);
  mira.querySelector("article.notes-article").dispatch("click");
  advanceUntil(() => findIn(f, "title-card") !== null, 30_000, "the Title_Card opens");
  assertStillBlocked(f, "the Title_Card opening");
  advanceUntil(() => findIn(f, "title-card__continue") !== null, 30_000, "Continue shows");
  advance(GHOST_IDLE_MS + 1000);
  assertStillBlocked(f, "the Title_Card");
  assert.deepEqual(f.ghostHooks, []);
  assertOneCancelCounted(f, () => {
    findIn(f, "title-card__continue").dispatch("click"); // phase idle
    assert.equal(findIn(f, "title-card"), null);
  });
});

// ---- A completed attempt opens note.txt through openFile (R6.16, R10.5) ---------------------

test("a completed Ghost_Attempt opens note.txt in a new focused window on top", (t) => {
  const f = mountGame(t, { level: 4 });
  assert.deepEqual(windowIds(f), []);
  advance(GHOST_IDLE_MS);
  assert.ok(ghostEl(f));
  advance(DRIFT_TIME_MS + GHOST_PAUSE_MS - 1);
  assert.equal(f.desktop.wm.getState().windows[NOTE_WINDOW_ID], undefined);
  advance(1);
  assert.equal(ghostEl(f), null, "the element is removed");
  const state = f.desktop.wm.getState();
  assert.deepEqual(windowIds(f), [NOTE_WINDOW_ID], "only note.txt opened");
  assert.equal(state.focusedId, NOTE_WINDOW_ID, "note.txt is focused");
  assert.equal(state.order.at(-1), NOTE_WINDOW_ID, "note.txt is on top");
  const wins = f.desktop.element.querySelectorAll(`div.window[data-window-id="${NOTE_WINDOW_ID}"]`);
  assert.equal(wins.length, 1, "one note.txt window element");
  assert.equal(wins[0].classList.contains("is-focused"), true);
  assert.equal(wins[0].querySelector("article.notes-article") !== null, true, "the Notes_Window content");
  assert.equal(f.ghostHooks.length, 1);
  assert.deepEqual(savedScareIds(f), ["ghostCursor"]);
});

test("a completed Ghost_Attempt focuses the existing note.txt window instead of opening a second one", (t) => {
  const f = mountGame(t, { level: 4 });
  f.desktop.openFile("note.txt");
  const noteWin = f.desktop.element.querySelector(`div.window[data-window-id="${NOTE_WINDOW_ID}"]`);
  assert.ok(noteWin);
  f.desktop.openFile("thoughts.txt"); // another window on top, focused
  assert.equal(f.desktop.wm.getState().focusedId, "file:thoughts.txt");
  const before = windowIds(f);

  advance(GHOST_IDLE_MS + DRIFT_TIME_MS + GHOST_PAUSE_MS);
  assert.equal(ghostEl(f), null);
  assert.equal(f.ghostHooks.length, 1, "the attempt completed");
  const state = f.desktop.wm.getState();
  assert.deepEqual(windowIds(f), before, "no new window");
  assert.equal(state.focusedId, NOTE_WINDOW_ID, "the existing note.txt window is focused");
  assert.equal(state.order.at(-1), NOTE_WINDOW_ID, "and raised to the top");
  const wins = f.desktop.element.querySelectorAll(`div.window[data-window-id="${NOTE_WINDOW_ID}"]`);
  assert.deepEqual(wins, [noteWin], "the same window element, not a second one");
});

test("a completed Ghost_Attempt restores a minimized note.txt window", (t) => {
  const f = mountGame(t, { level: 4 });
  f.desktop.openFile("note.txt");
  f.desktop.wm.minimize(NOTE_WINDOW_ID);
  assert.equal(f.desktop.wm.getState().windows[NOTE_WINDOW_ID].minimized, true);

  advance(GHOST_IDLE_MS + DRIFT_TIME_MS + GHOST_PAUSE_MS);
  assert.equal(f.ghostHooks.length, 1, "the attempt completed");
  const state = f.desktop.wm.getState();
  assert.deepEqual(windowIds(f), [NOTE_WINDOW_ID]);
  assert.equal(state.windows[NOTE_WINDOW_ID].minimized, false, "restored");
  assert.equal(state.focusedId, NOTE_WINDOW_ID, "focused");
});
