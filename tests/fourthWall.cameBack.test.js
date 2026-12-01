// Unit tests for the Came_Back hook and the two Fourth_Wall Thoughts on a real
// Desktop (task 7.8): the Absence_Threshold edges, no hook for a null
// Previous_Seen_At, the hook after onDesktopShown and once per Desktop, and,
// with a Thought_Bubble installed as in src/main.js, t-cameback under
// Calm_Mode, in the Thoughts_Window, at most once per save, and t-ghostcursor
// after a completed Ghost_Attempt.
// _Requirements: 5.3, 5.4, 5.5, 5.6, 5.7, 6.7, 7.11, 12.2f, 12.2g_
//
// Setup: tests/fakeDom.js, mocked setTimeout/setInterval/Date (one clock for
// the Desktop, the Fourth_Wall, the Scare_Gate, and the Thought_Bubble), a
// fake Progress_Store (tests/thoughtSim.js createFakeStore) behind every
// loadProgress / saveProgress, and a fake Visibility_Source.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { mountDesktop } from "../src/os/desktop.js";
import { installThoughtBubble } from "../src/os/thoughtBubble.js";
import { applyCalmMode, isCalmMode } from "../src/os/controls.js";
import { createScareGate, setScareGate, clearScares } from "../src/game/scares.js";
import { defaultProgress } from "../src/game/progress.js";
import { getThought, catchUpIds } from "../src/game/thoughts.js";
import { makeDoc } from "./fakeDom.js";
import { createFakeStore, createFakeVisibility } from "./thoughtSim.js";

// 2026-01-15 20:00 local time: outside the Late_Night_Window.
const START = new Date(2026, 0, 15, 20, 0, 0).getTime();
const THRESHOLD = 43_200_000; // Absence_Threshold, 12 hours (from the requirements)
const CAMEBACK_TEXT = "You came back. I knew you would.";
const GHOST_TEXT = "I didn't click that.";

// Progress at Chapter_Level `level`, Tutorial_Done set, with extra fields.
function progressAt(level, extra = {}) {
  const p = defaultProgress();
  p.tutorialComplete = true;
  for (let n = 1; n <= 6; n++) p[`chapter${n}Complete`] = level >= n;
  return { ...p, ...extra };
}

// Every story Thought a Desktop_Shown_Event could offer at `level`, so only the
// Fourth_Wall Thoughts can start a bubble in these tests.
function storyIdsAt(level) {
  const ids = catchUpIds(progressAt(level));
  return ids.includes("t-desktop") ? ids : ["t-desktop", ...ids];
}

// ---- fixture ------------------------------------------------------------------

// One world per test: mocked timers and Date, a fake document, one store.
function createWorld(t, { stored, calm = false } = {}) {
  mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: START });
  const prevDocument = globalThis.document;
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  applyCalmMode(calm);

  const world = {
    doc,
    store: createFakeStore({ initial: stored }),
    visibility: createFakeVisibility(),
    shells: [],
    log: [], // hook and think calls in order: { name, t }
  };
  // mock.timers.tick(n) sets Date to the end of the tick before it runs the
  // callbacks, so a timer set inside a callback would start late. One 1 ms
  // tick at a time keeps every timer and Date reading on its own millisecond.
  world.advance = (ms) => {
    for (let i = 0; i < ms; i++) mock.timers.tick(1);
  };
  // Moves Date without firing timers (a long hidden period or a closed page).
  world.setTime = (ms) => mock.timers.setTime(ms);
  t.after(() => {
    for (const s of world.shells) s.destroy();
    clearScares();
    applyCalmMode(false);
    mock.timers.reset();
    globalThis.document = prevDocument;
  });
  return world;
}

// One page load wired as mountDesktop in src/main.js: a new Scare_Gate, a real
// Desktop with fourthWall: true whose hooks call think(...), then a real
// Thought_Bubble on desktop.thoughtHost. markShown is left to the test.
function mountShell(world) {
  const { doc, store, visibility, log } = world;
  const gate = createScareGate({ isCalmMode });
  setScareGate(gate);

  let thoughts = null;
  const think = (event) => {
    log.push({ name: `think:${event.type}`, t: Date.now() });
    if (thoughts) thoughts.notify(event);
  };
  const root = doc.createElement("div");
  doc.body.appendChild(root);
  const desktop = mountDesktop(root, {
    doc,
    runner: {},
    loadProgress: () => store.load(),
    saveProgress: store.saverFor("desktop"),
    screen: () => ({ width: 1280, height: 720 }),
    announce: () => {},
    now: () => Date.now(),
    isHidden: visibility.isPageHidden,
    onVisibilityChange: visibility.subscribe,
    noteKeystroke: () => gate.noteKeystroke(),
    onDesktopShown: () => {
      log.push({ name: "onDesktopShown", t: Date.now() });
      think({ type: "desktopShown" });
    },
    // As in src/main.js (R5.5, R6.7): Thought-only hooks.
    fourthWall: true,
    isTyping: () => gate.isTyping(),
    onCameBack: () => {
      log.push({ name: "onCameBack", t: Date.now() });
      think({ type: "cameBack" });
    },
    onGhostCursorOpened: () => {
      log.push({ name: "onGhostCursorOpened", t: Date.now() });
      think({ type: "ghostCursorOpened" });
    },
  });
  thoughts = installThoughtBubble({
    host: desktop.thoughtHost,
    doc,
    announce: () => {},
    isTyping: () => gate.isTyping(),
    visibility,
    isCalm: isCalmMode,
    loadProgress: () => store.load(),
    saveProgress: store.saverFor("bubble"),
    getProgress: () => desktop.getProgress(),
    onShownChange: (ids) => desktop.setShownThoughtIds(ids),
    focusFallback: desktop.focusIconGrid,
  });

  let destroyed = false;
  const shell = {
    desktop,
    thoughts,
    gate,
    // Same order as the src/main.js destroy wrapper (bubble first).
    destroy() {
      if (destroyed) return;
      destroyed = true;
      thoughts.destroy();
      desktop.destroy();
    },
  };
  world.shells.push(shell);
  return shell;
}

// ---- helpers --------------------------------------------------------------------

const names = (world, name) => world.log.filter((e) => e.name === name);
const bubbles = (s) =>
  s.desktop.thoughtHost.children.filter((el) => el.classList.contains("thought-bubble"));
const bubbleIds = (s) => bubbles(s).map((el) => el.dataset.thoughtId);
const queuedIds = (s) => s.thoughts.getState().queue.map((e) => e.id);

// Lines of the Thoughts_Window (thoughts.txt), opened through the Desktop.
function thoughtsLines(s) {
  s.desktop.openFile("thoughts.txt");
  const win = s.desktop.element.querySelector('div.window[data-window-id="file:thoughts.txt"]');
  const article = win.find((e) => e.tagName === "ARTICLE");
  return article.children.map((p) => p.textContent);
}

// ---- Absence_Threshold (R5.3, R5.4, R12.2f) -----------------------------------------

test("an absence of 43,199,999 ms fires no onCameBack", (t) => {
  const world = createWorld(t, { stored: progressAt(0, { lastSeenAt: START - (THRESHOLD - 1) }) });
  const s = mountShell(world);
  s.desktop.markShown();
  assert.equal(names(world, "onDesktopShown").length, 1);
  assert.deepEqual(names(world, "onCameBack"), []);
  assert.deepEqual(names(world, "think:cameBack"), []);
});

test("an absence of exactly 43,200,000 ms fires onCameBack", (t) => {
  const world = createWorld(t, { stored: progressAt(0, { lastSeenAt: START - THRESHOLD }) });
  const s = mountShell(world);
  s.desktop.markShown();
  assert.deepEqual(names(world, "onCameBack").map((e) => e.t), [START]);
  assert.equal(names(world, "think:cameBack").length, 1);
});

test("a null Previous_Seen_At fires no onCameBack", (t) => {
  const stored = progressAt(0);
  assert.equal(stored.lastSeenAt, null);
  const world = createWorld(t, { stored });
  const s = mountShell(world);
  s.desktop.markShown();
  world.advance(10_000);
  assert.equal(names(world, "onDesktopShown").length, 1);
  assert.deepEqual(names(world, "onCameBack"), []);
});

test("onCameBack fires after onDesktopShown, at markShown and not at mount", (t) => {
  const world = createWorld(t, { stored: progressAt(0, { lastSeenAt: START - 2 * THRESHOLD }) });
  const s = mountShell(world);
  assert.deepEqual(world.log, [], "nothing fires before the Desktop_Shown_Event");
  s.desktop.markShown();
  assert.deepEqual(world.log.map((e) => e.name), [
    "onDesktopShown", "think:desktopShown", "onCameBack", "think:cameBack",
  ]);
});

test("onCameBack fires once per Desktop", (t) => {
  const world = createWorld(t, { stored: progressAt(0, { lastSeenAt: START - THRESHOLD }) });
  const s = mountShell(world);
  s.desktop.markShown();
  s.desktop.markShown();
  // Hidden and visible transitions (the hidden one saves a new lastSeenAt) fire nothing,
  // even after 12 hours hidden.
  world.advance(5000);
  world.visibility.set(true);
  world.setTime(START + 5000 + THRESHOLD);
  world.visibility.set(false);
  s.desktop.markShown();
  world.advance(10_000);
  assert.equal(names(world, "onDesktopShown").length, 1);
  assert.equal(names(world, "onCameBack").length, 1);
});

// ---- t-cameback with a Thought_Bubble (R5.5 to R5.7, R7.11, R12.2f) ----------------------

test("t-cameback shows under Calm_Mode with the instant (no fade) bubble", (t) => {
  const world = createWorld(t, {
    calm: true,
    stored: progressAt(0, { calmMode: true, lastSeenAt: START - THRESHOLD, shownThoughtIds: ["t-desktop"] }),
  });
  const s = mountShell(world);
  s.desktop.markShown();
  assert.deepEqual(queuedIds(s), ["t-cameback"]);
  assert.deepEqual(bubbleIds(s), []);

  world.advance(999); // the Thought_Delay
  assert.deepEqual(bubbleIds(s), []);
  world.advance(1);
  assert.deepEqual(bubbleIds(s), ["t-cameback"]);
  const el = bubbles(s)[0];
  assert.equal(el.querySelector(".thought-bubble__text").textContent, CAMEBACK_TEXT);
  assert.equal(el.classList.contains("thought-bubble--fade"), false, "Calm_Mode: no fade");
  assert.deepEqual(world.store.peek().shownThoughtIds, ["t-desktop", "t-cameback"]);
});

test("t-cameback waits for the Thought_Holds: typing delays the start", (t) => {
  const world = createWorld(t, {
    stored: progressAt(0, { lastSeenAt: START - THRESHOLD, shownThoughtIds: ["t-desktop"] }),
  });
  const s = mountShell(world);
  s.desktop.markShown();
  world.advance(500);
  s.gate.noteKeystroke(); // typing until START + 3500
  world.advance(2999);
  assert.deepEqual(bubbleIds(s), [], "held while typing");
  world.advance(1 + 250); // the bubble re-reads typing at most every 250 ms
  assert.deepEqual(bubbleIds(s), ["t-cameback"]);
});

test("a shown t-cameback is listed in the Thoughts_Window in Shown_Thought_Ids order", (t) => {
  const world = createWorld(t, {
    stored: progressAt(0, { lastSeenAt: START - THRESHOLD, shownThoughtIds: ["t-desktop"] }),
  });
  const s = mountShell(world);
  s.desktop.markShown();
  world.advance(1000);
  assert.deepEqual(bubbleIds(s), ["t-cameback"]);
  assert.deepEqual(thoughtsLines(s), [getThought("t-desktop").text, CAMEBACK_TEXT]);
});

test("t-cameback shows at most once per save, also after a reload with a new long absence", (t) => {
  const world = createWorld(t, {
    stored: progressAt(0, { lastSeenAt: START - THRESHOLD, shownThoughtIds: ["t-desktop"] }),
  });
  const first = mountShell(world);
  first.desktop.markShown();
  world.advance(1000);
  assert.deepEqual(bubbleIds(first), ["t-cameback"]);
  // A second cameBack event in the same Desktop offers nothing.
  first.thoughts.notify({ type: "cameBack" });
  world.advance(20_000);
  assert.deepEqual(queuedIds(first), []);
  first.destroy();

  // Reload 13 hours later: the hook fires again, the bubble does not.
  world.setTime(START + 13 * 60 * 60 * 1000);
  const second = mountShell(world);
  second.desktop.markShown();
  assert.equal(names(world, "onCameBack").length, 2);
  assert.deepEqual(queuedIds(second), []);
  world.advance(20_000);
  assert.deepEqual(bubbleIds(second), []);
  assert.deepEqual(world.store.peek().shownThoughtIds, ["t-desktop", "t-cameback"]);
  assert.deepEqual(thoughtsLines(second), [getThought("t-desktop").text, CAMEBACK_TEXT]);
});

// ---- t-ghostcursor after a completed Ghost_Attempt (R6.6, R6.7, R12.2g) --------------------

test("a completed Ghost_Attempt opens note.txt and offers t-ghostcursor", (t) => {
  const world = createWorld(t, { stored: progressAt(4, { shownThoughtIds: storyIdsAt(4) }) });
  const s = mountShell(world);
  // Fake layout for the Explorer_Icon, the Ghost_Target while the Explorer is closed.
  const icon = s.desktop.element.querySelector('div.desktop-icon[data-app-id="explorer"]');
  assert.ok(icon, "the Desktop has an Explorer_Icon");
  icon.getBoundingClientRect = () => ({ left: 16, top: 16, width: 72, height: 80, right: 88, bottom: 96 });
  s.desktop.markShown();
  assert.deepEqual(queuedIds(s), [], "no story Thought is pending");

  // Ghost_Idle_Time 20,000 ms, Drift_Time 2,000 ms, Ghost_Pause 500 ms.
  world.advance(20_000);
  const ghost = () => s.desktop.element.children.find((el) => el.classList.contains("fourth-wall__ghost"));
  assert.ok(ghost(), "the Ghost_Cursor_Element is on screen");
  world.advance(2499);
  assert.deepEqual(names(world, "onGhostCursorOpened"), []);
  assert.equal(s.desktop.wm.getState().windows["file:note.txt"], undefined);

  world.advance(1);
  assert.equal(ghost(), undefined, "the element is removed");
  assert.ok(s.desktop.wm.getState().windows["file:note.txt"], "note.txt opened through openFile");
  assert.deepEqual(names(world, "onGhostCursorOpened").map((e) => e.t), [START + 22_500]);
  assert.equal(names(world, "think:ghostCursorOpened").length, 1);
  assert.deepEqual(queuedIds(s), ["t-ghostcursor"]);
  assert.deepEqual(world.store.peek().shownScareIds, ["ghostCursor"]);

  world.advance(1000); // the Thought_Delay
  assert.deepEqual(bubbleIds(s), ["t-ghostcursor"]);
  assert.equal(bubbles(s)[0].querySelector(".thought-bubble__text").textContent, GHOST_TEXT);
  assert.deepEqual(thoughtsLines(s).at(-1), GHOST_TEXT);
});
