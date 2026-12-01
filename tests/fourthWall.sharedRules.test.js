// Shared rules of every Fourth_Wall_Scare on a real Desktop (task 7.6).
// _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 12.2a_
//
// Each test mounts the real Desktop with `fourthWall: true` and a real
// Atmosphere, wired as in src/main.js: a real Scare_Gate (createScareGate,
// setScareGate) on the fake clock, `isTyping: () => gate.isTyping()`, the
// Late_Night_Message request, the Ending toasts, and `atmosphere.cancel()` on
// an ending choice. Timers are mocked (node:test mock.timers) and the Clock
// starts at 01:00 local time, inside the Late_Night_Window.
//
// A scare "starts" when its visible effect begins:
//   tabTitle     the document title is set to "come back..."
//   fileGlitch   an Explorer Row_Name text is set to "n_corvin"
//   ghostCursor  a .fourth-wall__ghost element is appended to the Desktop
//   lateNight    the Late_Night_Message toast mounts in the Atmosphere_Slot
//
// How each scare is attempted at a moment `d`:
//   tabTitle and lateNight are attempted directly at d (hide the page, or the
//   Desktop_Shown_Event through markShown). fileGlitch and ghostCursor are
//   idle scares: a Player_Input at d - idle time makes their idle timer due
//   exactly at d.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { mountDesktop } from "../src/os/desktop.js";
import { installAtmosphere, RETRY_DELAY_MS } from "../src/os/atmosphere.js";
import { PLAYER_INPUT_EVENTS } from "../src/os/fourthWall.js";
import { createScareGate, setScareGate, clearScares, TYPING_WINDOW_MS } from "../src/game/scares.js";
import { isCalmMode, onCalmModeChange, applyCalmMode } from "../src/os/controls.js";
import { defaultProgress } from "../src/game/progress.js";
import {
  COME_BACK_TITLE, GLITCH_NAME, GLITCH_IDLE_MS, GHOST_IDLE_MS,
} from "../src/game/fourthWallRules.js";
import {
  CHOICE_SEND, CHOICE_CLOSE, MIRA_MESSAGE, MIRA_TITLE, SIGN_IN_HOLD_MS,
  CREDITS_DELAY_MS, TITLE_CARD_DELAY_MS, TITLE_LINE_DELAY_MS,
} from "../src/game/ending.js";
import { makeDoc, FakeElement } from "./fakeDom.js";

// ---- Constants -----------------------------------------------------------------

// 2024-10-31 01:00 local time: inside the Late_Night_Window (00:00 to 03:59).
const START_MS = new Date(2024, 9, 31, 1, 0, 0).getTime();
// Mocked time moves in ticks of at most this size, aligned to multiples of it,
// so chained typing timers (40 ms) run and every planned moment is a tick end.
const STEP_MS = 20;
const ORIGINAL_TITLE = "Searching for the Developer That Doesn't Exist";
const GHOST_CLASS = "fourth-wall__ghost";
const SCARE_IDS = ["fileGlitch", "lateNight", "ghostCursor"];
// Player_Input of the glossary (R1.7).
const GLOSSARY_INPUT_EVENTS = [
  "keydown", "pointerdown", "pointermove", "mousedown", "mousemove", "wheel", "touchstart",
];

// Progress at Chapter_Level `level` (chapter1..level complete).
function progressAt(level) {
  const p = defaultProgress();
  for (let i = 1; i <= 6; i++) p[`chapter${i}Complete`] = i <= level;
  return p;
}

// ---- Fixture: a real Desktop wired as in src/main.js -------------------------------

// Mounts the Desktop at Chapter_Level `level`. With `explorer`, the File_Explorer
// is opened at t = 0 and its Row_Names are watched for the glitch.
function mountGame({ level = 6, explorer = false } = {}) {
  mock.timers.enable({ apis: ["setTimeout"] });
  const prevDocument = globalThis.document;
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  doc.defaultView = { innerWidth: 1280, innerHeight: 720 };
  doc.visibilityState = "visible";
  globalThis.document = doc; // controls.js applies Calm_Mode to the global document

  const f = {
    doc,
    elapsed: 0, // ms since mount; the Clock reads START_MS + elapsed
    choice: null, // ending choice made by the test, if any
    stored: progressAt(level),
    starts: [], // { name, t } one per scare start
    mountListeners: [], // document listeners added while the Desktop mounts
  };
  const now = () => START_MS + f.elapsed;
  const record = (name) => f.starts.push({ name, t: f.elapsed });

  // Document title: setting the Come_Back_Title is a tabTitle start.
  let title = ORIGINAL_TITLE;
  Object.defineProperty(doc, "title", {
    configurable: true,
    get: () => title,
    set(value) {
      title = String(value);
      if (title === COME_BACK_TITLE) record("tabTitle");
    },
  });

  // Keep the listener options passed while the Desktop mounts (R1.7).
  let mounting = false;
  const realAdd = doc.addEventListener;
  doc.addEventListener = function (type, fn, options) {
    if (mounting) f.mountListeners.push({ type, options });
    return realAdd.call(this, type, fn, options);
  };

  // One Scare_Gate on the fake clock, as src/main.js creates it.
  const gate = createScareGate({ now, isCalmMode });
  setScareGate(gate);
  doc.addEventListener("keydown", () => gate.noteKeystroke()); // as src/main.js

  const root = doc.createElement("div");
  doc.body.append(root);
  let atmosphere = null;
  mounting = true;
  const desktop = mountDesktop(root, {
    doc,
    now,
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
    onGhostCursorOpened: () => {},
  });
  mounting = false;
  atmosphere = installAtmosphere({
    dimEl: desktop.dimEl,
    toastHost: desktop.toastHost,
    announce: () => {},
    doc,
    onCalmModeChange,
    playSound: () => {},
    onToastChange: (visible) => {
      if (visible && atmosphere.visibleToastKind() === "lateNight") record("lateNight");
    },
    onLateNightShown: () => desktop.recordLateNightShown(),
    isLateNightBlocked: () => desktop.isLateNightBlocked(),
  });

  // Ghost_Cursor_Element appends to the Desktop root are ghostCursor starts.
  const el = desktop.element;
  el.appendChild = (child) => {
    const out = FakeElement.prototype.appendChild.call(el, child);
    if (child && child.classList && child.classList.contains(GHOST_CLASS)) record("ghostCursor");
    return out;
  };
  // The fake DOM has no layout: give the Explorer_Icon (the Ghost_Target) a box.
  const icon = el.querySelector('.desktop-icon[data-app-id="explorer"]');
  icon.getBoundingClientRect = () => ({ left: 16, top: 16, width: 72, height: 80 });

  Object.assign(f, { gate, desktop, atmosphere });
  if (explorer) openExplorer(f, record);

  f.teardown = () => {
    try {
      atmosphere.destroy(); // src/main.js destroys the Atmosphere before the Desktop
      desktop.destroy();
    } finally {
      clearScares();
      applyCalmMode(false);
      mock.timers.reset();
      globalThis.document = prevDocument;
    }
  };
  return f;
}

// Opens the File_Explorer and watches every Row_Name for the Glitch_Name.
function openExplorer(f, record) {
  f.desktop.openApp("explorer");
  const win = f.desktop.element.querySelector('div.window[data-window-id="app:explorer"]');
  assert.ok(win, "the Explorer_Window is open");
  const names = win.querySelectorAll(".explorer__name");
  assert.ok(win.querySelectorAll(".explorer__item--unlocked").length > 0, "an unlocked row exists");
  for (const nameEl of names) {
    let text = nameEl.textContent;
    Object.defineProperty(nameEl, "textContent", {
      configurable: true,
      get: () => text,
      set(value) {
        const prev = text;
        text = String(value);
        if (text === GLITCH_NAME && prev !== GLITCH_NAME) record("fileGlitch");
      },
    });
  }
}

// Runs fn(f) on a fresh Desktop and always cleans up (scares, gate, timers).
const withGame = (opts, fn) => () => {
  const f = mountGame(opts);
  try {
    fn(f);
  } finally {
    f.teardown();
  }
};

// ---- Time --------------------------------------------------------------------------

// Moves mocked time to `target` ms since mount. The Clock is updated before
// each tick, so timer callbacks read the tick's end time.
function advanceTo(f, target) {
  while (f.elapsed < target) {
    const next = Math.min(target, (Math.floor(f.elapsed / STEP_MS) + 1) * STEP_MS);
    const ms = next - f.elapsed;
    f.elapsed = next;
    mock.timers.tick(ms);
  }
}

// Runs each { t, run } at its time (stable order for equal times), then
// advances to `until`.
function runTimeline(f, events, until) {
  const sorted = [...events].sort((a, b) => a.t - b.t);
  for (const event of sorted) {
    advanceTo(f, event.t);
    event.run();
  }
  advanceTo(f, until);
}

// ---- Queries -------------------------------------------------------------------------

const hasClass = (name) => (e) => (e.className || "").split(/\s+/).includes(name);
const findIn = (f, name) => f.desktop.element.find(hasClass(name)) || null;
const startTimes = (f, name) => f.starts.filter((s) => s.name === name).map((s) => s.t);
const savedScareIds = (f) => (Array.isArray(f.stored.shownScareIds) ? f.stored.shownScareIds : []);

// Title of the open Unlock_Dialog in the #dialog-layer, or null.
function dialogTitle(f) {
  const el = f.desktop.dialogLayer.querySelector(".unlock-dialog__title");
  return el ? el.textContent : null;
}

// Shown text of the Mira_Message_Window (its line texts joined by "\n").
function miraArticle(f) {
  const win = f.desktop.element.querySelector(`div.window[data-window-id="file:${MIRA_TITLE}"]`);
  return win ? win.querySelector("article.notes-article") : null;
}
function miraText(f) {
  const article = miraArticle(f);
  return article ? article.querySelectorAll("p.notes-article__line").map((p) => p.textContent).join("\n") : "";
}

// Ending_Reducer phase as seen on screen (the Desktop does not expose it).
function phaseOf(f) {
  if (findIn(f, "ending-b")) return "bScreen";
  if (findIn(f, "title-card")) return findIn(f, "title-card__continue") ? "aContinue" : "aTitle";
  if (f.choice === "B") return "bSignIn";
  if (f.choice === "A") {
    if (miraText(f) !== MIRA_MESSAGE) return "aTyping";
    return f.atmosphere.visibleToastKind() === "mira" ? "aToast" : "aWaitCredits";
  }
  return dialogTitle(f) === "send_evidence.exe" ? "choice" : "idle";
}

// ---- Player actions ----------------------------------------------------------------

function input(f, type = "pointermove") {
  return f.doc.dispatch(type, { type, clientX: 40, clientY: 50 });
}

function setHidden(f, hidden) {
  f.doc.visibilityState = hidden ? "hidden" : "visible";
  f.doc.dispatch("visibilitychange", { type: "visibilitychange" });
}

// Clicks Close on any visible Atmosphere Toast, so only the rule under test
// can drop the Late_Night_Message.
function closeToasts(f) {
  for (const btn of f.desktop.toastHost.querySelectorAll(".toast__close")) btn.dispatch("click");
  assert.equal(f.atmosphere.isToastVisible(), false);
}

function openChoice(f) {
  f.desktop.openFile("send_evidence.exe");
  assert.equal(dialogTitle(f), "send_evidence.exe", "the Ending_Choice_Dialog is open");
}

function choose(f, choice) {
  const label = choice === "A" ? CHOICE_SEND : CHOICE_CLOSE;
  const btn = f.desktop.dialogLayer.querySelectorAll("button.unlock-dialog__choice")
    .find((b) => b.textContent === label);
  assert.ok(btn, `the "${label}" button exists`);
  btn.dispatch("click");
  f.choice = choice;
}

// The Typing_Shortcut: a click on the letter shows it in full (typingDone).
function finishTyping(f) {
  miraArticle(f).dispatch("click");
  assert.equal(miraText(f), MIRA_MESSAGE);
}

// ---- The four Fourth_Wall_Scares -----------------------------------------------------

// idleMs: Idle_Time before an idle scare is attempted (0: attempted directly).
// fire(f): the direct attempt at moment d (nothing for the idle scares).
const SCARES = [
  {
    name: "tabTitle",
    idleMs: 0,
    explorer: false,
    fire: (f) => {
      setHidden(f, true);
      setHidden(f, false);
    },
  },
  { name: "fileGlitch", idleMs: GLITCH_IDLE_MS, explorer: true, fire: () => {} },
  { name: "ghostCursor", idleMs: GHOST_IDLE_MS, explorer: false, fire: () => {} },
  {
    name: "lateNight",
    idleMs: 0,
    explorer: false,
    fire: (f) => {
      closeToasts(f);
      f.desktop.markShown(); // the Desktop_Shown_Event requests the message
    },
  },
];

// Timeline events that attempt `scare` at moment d. `check(f)` runs at d
// first, to confirm the blocking state the test claims.
function attemptAt(f, scare, d, check = () => {}) {
  const events = [];
  if (scare.idleMs > 0) events.push({ t: d - scare.idleMs, run: () => input(f) });
  events.push({
    t: d,
    run: () => {
      check(f);
      scare.fire(f);
    },
  });
  return events;
}

// The scare under test never started and recorded no Scare_Id (R1.6).
function assertNoStart(f, scare) {
  assert.deepEqual(startTimes(f, scare.name), [], `${scare.name} must not start`);
  if (SCARE_IDS.includes(scare.name)) {
    assert.equal(savedScareIds(f).includes(scare.name), false, `${scare.name} must not be recorded`);
  }
}

// ---- Baseline: each scare starts on this Desktop when nothing blocks it ---------------

// Positive controls for the blocked cases below: same Desktop, same attempt.
for (const scare of SCARES) {
  for (const level of [4, 6]) {
    test(`baseline: ${scare.name} starts at Chapter_Level ${level} with nothing blocking`,
      withGame({ level, explorer: scare.explorer }, (f) => {
        const d = 100 + scare.idleMs;
        runTimeline(f, attemptAt(f, scare, d), d);
        assert.deepEqual(startTimes(f, scare.name), [d]);
      }));
  }
}

// ---- R1.2: Calm_Mode ------------------------------------------------------------------

for (const scare of SCARES) {
  test(`R1.2: ${scare.name} does not start under Calm_Mode`,
    withGame({ level: 6, explorer: scare.explorer }, (f) => {
      applyCalmMode(true);
      const d = 100 + scare.idleMs;
      // Long enough for the Atmosphere's one retry of the Late_Night_Message.
      runTimeline(f, attemptAt(f, scare, d), d + RETRY_DELAY_MS + 500);
      assertNoStart(f, scare);
    }));
}

// ---- R1.3: the Typing_Window ------------------------------------------------------------

test("R1.3: the Typing_Window is 3000 ms", () => {
  assert.equal(TYPING_WINDOW_MS, 3000);
});

// A keystroke is noted through the Desktop's noteKeystroke path (the Scare_Gate),
// `gap` ms before the attempt. 2999 ms earlier blocks; 3000 ms earlier allows.
for (const scare of SCARES) {
  for (const [gap, allowed] of [[2999, false], [3000, true]]) {
    test(`R1.3: ${scare.name} with a keystroke ${gap} ms earlier ${allowed ? "starts" : "does not start"}`,
      withGame({ level: 6, explorer: scare.explorer }, (f) => {
        // Idle scares: the Player_Input at 100 makes the idle timer due at d.
        const d = scare.idleMs > 0 ? 100 + scare.idleMs : 3100;
        const events = attemptAt(f, scare, d);
        events.push({ t: d - gap, run: () => f.gate.noteKeystroke() });
        runTimeline(f, events, d);
        assert.equal(f.gate.isTyping(), !allowed);
        assert.deepEqual(startTimes(f, scare.name), allowed ? [d] : []);
      }));
  }
}

// ---- R1.4: Desktop_Dialogs ----------------------------------------------------------------

const T_OPEN = 1000; // the Desktop_Dialog (or the ending) starts here

// open: events that open the dialog; openedAt: when it is on screen.
const DIALOGS = [
  {
    kind: "Puzzle_Dialog",
    level: 4, // door_log.csv is locked with the Chapter 5 puzzle
    open: (f) => [{ t: T_OPEN, run: () => f.desktop.openFile("door_log.csv") }],
    openedAt: T_OPEN,
    isOpen: (f) => dialogTitle(f) === "Access Denied" && f.desktop.dialogLayer.querySelector(".puzzle__run") !== null,
  },
  {
    kind: "Not_Available_Dialog",
    level: 4, // trace.exe needs door_log.csv first
    open: (f) => [{ t: T_OPEN, run: () => f.desktop.openFile("trace.exe") }],
    openedAt: T_OPEN,
    isOpen: (f) => dialogTitle(f) === "Not available yet",
  },
  {
    kind: "Ending_Choice_Dialog",
    level: 6,
    open: (f) => [{ t: T_OPEN, run: () => openChoice(f) }],
    openedAt: T_OPEN,
    isOpen: (f) => dialogTitle(f) === "send_evidence.exe" && phaseOf(f) === "choice",
  },
  {
    kind: "Ending_B_Screen",
    level: 6,
    open: (f) => [
      { t: T_OPEN, run: () => openChoice(f) },
      { t: T_OPEN, run: () => choose(f, "B") },
    ],
    openedAt: T_OPEN + SIGN_IN_HOLD_MS,
    isOpen: (f) => findIn(f, "ending-b") !== null,
  },
  {
    kind: "Title_Card",
    level: 6,
    open: (f) => [
      { t: T_OPEN, run: () => openChoice(f) },
      { t: T_OPEN, run: () => choose(f, "A") },
      { t: T_OPEN, run: () => finishTyping(f) },
    ],
    openedAt: T_OPEN + CREDITS_DELAY_MS + TITLE_CARD_DELAY_MS,
    isOpen: (f) => findIn(f, "title-card") !== null,
  },
];

for (const dialog of DIALOGS) {
  for (const scare of SCARES) {
    test(`R1.4: ${scare.name} does not start while the ${dialog.kind} is open`,
      withGame({ level: dialog.level, explorer: scare.explorer }, (f) => {
        // Attempted 100 ms after the dialog is on screen (idle scares: a
        // Player_Input then, due a full idle time later, dialog still open).
        const d = dialog.openedAt + 100 + scare.idleMs;
        const check = () => assert.ok(dialog.isOpen(f), `the ${dialog.kind} is open at ${d} ms`);
        runTimeline(f, [...dialog.open(f), ...attemptAt(f, scare, d, check)], d + 500);
        assertNoStart(f, scare);
      }));
  }
}

// ---- R1.5: Ending_Sequence phases ------------------------------------------------------------

// One timeline for every phase: the Ending_Choice_Dialog opens at T_OPEN and
// stays open until T_CHOOSE; Ending_A's letter is finished at T_FINISH.
const T_CHOOSE = 25000;
const T_FINISH = T_CHOOSE + 1000;
const A_TOAST = T_FINISH + CREDITS_DELAY_MS;
const A_TITLE = A_TOAST + TITLE_CARD_DELAY_MS;
const A_CONTINUE = A_TITLE + TITLE_LINE_DELAY_MS;
const B_SCREEN = T_CHOOSE + SIGN_IN_HOLD_MS;

// d: a moment inside the phase. The idle scares get their Player_Input at
// d - idle time, so their idle timer would be due inside the phase.
const PHASES = [
  { phase: "aTyping", choice: "A", finish: false, d: T_CHOOSE + 500 },
  { phase: "aWaitCredits", choice: "A", finish: true, d: T_FINISH + 1000 },
  { phase: "aToast", choice: "A", finish: true, d: A_TOAST + 1500 },
  { phase: "aTitle", choice: "A", finish: true, d: A_TITLE + 740 },
  { phase: "aContinue", choice: "A", finish: true, d: A_CONTINUE + 1500 },
  { phase: "bSignIn", choice: "B", finish: false, d: T_CHOOSE + 8100 },
  { phase: "bScreen", choice: "B", finish: false, d: B_SCREEN + 1500 },
];

for (const plan of PHASES) {
  for (const scare of SCARES) {
    test(`R1.5: ${scare.name} does not start in the Ending_Sequence phase ${plan.phase}`,
      withGame({ level: 6, explorer: scare.explorer }, (f) => {
        const events = [
          { t: T_OPEN, run: () => openChoice(f) },
          { t: T_CHOOSE, run: () => choose(f, plan.choice) },
        ];
        if (plan.finish) events.push({ t: T_FINISH, run: () => finishTyping(f) });
        const check = () => assert.equal(phaseOf(f), plan.phase, `phase at ${plan.d} ms`);
        runTimeline(f, [...events, ...attemptAt(f, scare, plan.d, check)], plan.d + 500);
        assertNoStart(f, scare);
      }));
  }
}

// ---- R1.7: passive Player_Input listeners -------------------------------------------------------

test("R1.7: Player_Input is the glossary list", () => {
  assert.deepEqual([...PLAYER_INPUT_EVENTS], GLOSSARY_INPUT_EVENTS);
});

test("R1.7: every Player_Input listener the Desktop adds to the document is passive",
  withGame({ level: 6 }, (f) => {
    for (const type of GLOSSARY_INPUT_EVENTS) {
      const added = f.mountListeners.filter((l) => l.type === type);
      assert.ok(added.length >= 1, `a ${type} listener is added`);
      for (const { options } of added) {
        assert.equal(options && options.passive, true, `the ${type} listener is passive`);
      }
    }
  }));

// Dispatches one Player_Input on the document with spies for the methods the
// Fourth_Wall must never call. Returns what the Game's listener received.
function sendToGame(f, game, type) {
  const calls = [];
  const data = { type, key: "x", clientX: 40, clientY: 50, deltaY: 3, timeStamp: f.elapsed };
  const before = game.length;
  const e = f.doc.dispatch(type, {
    ...data,
    preventDefault() { calls.push("preventDefault"); },
    stopPropagation() { calls.push("stopPropagation"); },
    stopImmediatePropagation() { calls.push("stopImmediatePropagation"); },
  });
  // The Game's listener ran during the dispatch itself (no delay).
  assert.equal(game.length, before + 1, `the Game received the ${type}`);
  const got = game[before];
  assert.equal(got.event, e, `the Game received the same ${type} event`);
  assert.deepEqual(got.data, data, `the ${type} event is unchanged`);
  assert.equal(e.defaultPrevented, false);
  assert.deepEqual(calls, [], `nothing cancelled or stopped the ${type}`);
}

test("R1.7: each Player_Input reaches the Game unchanged, also while a glitch or a Ghost_Attempt runs",
  withGame({ level: 6, explorer: true }, (f) => {
    // The Game's own document listeners, added after the Desktop mounted.
    const game = [];
    const keys = ["type", "key", "clientX", "clientY", "deltaY", "timeStamp"];
    for (const type of GLOSSARY_INPUT_EVENTS) {
      f.doc.addEventListener(type, (e) => {
        game.push({ event: e, data: Object.fromEntries(keys.map((k) => [k, e[k]])) });
      });
    }

    advanceTo(f, 100);
    for (const type of GLOSSARY_INPUT_EVENTS) sendToGame(f, game, type);

    // During the File_Name_Glitch (Idle_Reset at 100, glitch at 3100).
    advanceTo(f, 3200);
    assert.deepEqual(startTimes(f, "fileGlitch"), [3100]);
    sendToGame(f, game, "wheel");

    // During the first Ghost_Attempt (due 20000 ms after the wheel): input cancels it.
    advanceTo(f, 3200 + GHOST_IDLE_MS + 100);
    assert.ok(findIn(f, GHOST_CLASS), "the Ghost_Cursor_Element is on screen");
    sendToGame(f, game, "pointermove");
    assert.equal(findIn(f, GHOST_CLASS), null, "the input ended the Ghost_Attempt");

    // During the one retry: a keydown cancels it, and still reaches the Game.
    advanceTo(f, f.elapsed + GHOST_IDLE_MS);
    assert.ok(findIn(f, GHOST_CLASS), "the retry is on screen");
    sendToGame(f, game, "keydown");
    assert.equal(findIn(f, GHOST_CLASS), null, "the keydown ended the retry");
  }));
