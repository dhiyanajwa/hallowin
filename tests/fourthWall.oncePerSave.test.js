// Once per save for every Once_Only_Scare (task 7.7).
//
// Each test runs the real Desktop (mountDesktop with fourthWall: true) plus a
// real Atmosphere wired as in src/main.js (requestLateNightMessage,
// onLateNightShown, isLateNightBlocked), on tests/fakeDom.js, with mocked
// setTimeout/setInterval, a stubbed localStorage behind the real
// loadProgress/saveProgress, and a real Scare_Gate on a virtual clock.
// A "reload" destroys the mounted app (as the main.js destroy wrapper does)
// and mounts a new one from the saved Progress. "Reset game" is the confirmed
// Start_Menu reset (.reset-button, then .reset-yes); onReset tears the app
// down, and a fresh Desktop is mounted from the reset store.
//
// _Requirements: 1.10, 1.11, 1.12, 3.10, 4.8, 6.6, 8.15, 12.2b_
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { mountDesktop } from "../src/os/desktop.js";
import { installAtmosphere } from "../src/os/atmosphere.js";
import { isCalmMode, onCalmModeChange, applyCalmMode } from "../src/os/controls.js";
import { createScareGate, setScareGate, clearScares } from "../src/game/scares.js";
import {
  defaultProgress,
  loadProgress,
  saveProgress,
  normalizeShownScareIds,
} from "../src/game/progress.js";
import {
  GLITCH_NAME,
  GLITCH_IDLE_MS,
  GLITCH_DURATION_MS,
  GHOST_IDLE_MS,
  DRIFT_TIME_MS,
  GHOST_PAUSE_MS,
} from "../src/game/fourthWallRules.js";
import { makeDoc } from "./fakeDom.js";

// Local-time clocks: 01:00 is inside the Late_Night_Window, 20:00 is not.
const LATE_START = new Date(2024, 9, 31, 1, 0, 0, 0).getTime();
const EVENING_START = new Date(2024, 9, 31, 20, 0, 0, 0).getTime();

const STEP_MS = 50; // virtual time step; each step ticks the mocked timers
const GHOST_RUN_MS = GHOST_IDLE_MS + DRIFT_TIME_MS + GHOST_PAUSE_MS + 500;
const NOTE_WINDOW = "file:note.txt";
const GHOST_SELECTOR = ".fourth-wall__ghost";
const CHAPTER_FLAGS = [
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
];

// Progress after the tutorial with chapters 1..level complete.
function progressAt(level, extra = {}) {
  const out = { ...defaultProgress(), tutorialComplete: true, ...extra };
  CHAPTER_FLAGS.forEach((key, i) => {
    out[key] = i < level;
  });
  return out;
}

// In-memory localStorage, so the real progress functions and "Reset game"
// never touch a real store.
function stubStorage() {
  const had = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const store = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    writable: true,
    value: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
  });
  return () => {
    if (had) Object.defineProperty(globalThis, "localStorage", had);
    else delete globalThis.localStorage;
  };
}

const storedIds = () => normalizeShownScareIds(loadProgress().shownScareIds);

// Sets up the fake page and returns env. Everything is undone in t.after.
function setupEnv(t, { start, level }) {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const restoreStorage = stubStorage();
  const prevDocument = globalThis.document;
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  saveProgress(progressAt(level));

  const env = {
    doc,
    nowMs: start,
    failing: false,
    // One entry per saveProgress call: the Scare_Ids it would newly add.
    saves: [],
    apps: [],
  };

  t.after(() => {
    for (const app of env.apps) app.destroy();
    clearScares();
    applyCalmMode(false);
    mock.timers.reset();
    restoreStorage();
    globalThis.document = prevDocument;
  });
  return env;
}

// The Desktop's injected save: records which Scare_Ids each save adds to the
// store, and throws while env.failing is set (storage blocked).
function saverFor(env) {
  return (progress) => {
    const before = storedIds();
    const after = normalizeShownScareIds(progress && progress.shownScareIds);
    const added = after.filter((id) => !before.includes(id));
    env.saves.push({ added, ok: !env.failing });
    if (env.failing) throw new Error("storage blocked (test)");
    saveProgress(progress);
  };
}

// Save attempts that add `id` to the store ({ ok } each).
const addsOf = (env, id) => env.saves.filter((s) => s.added.includes(id));

// Mounts one "page": a Scare_Gate, the real Desktop, and the Atmosphere,
// wired as mountDesktop in src/main.js. Progress comes from the store.
function mountApp(env) {
  const gate = createScareGate({ now: () => env.nowMs, isCalmMode });
  setScareGate(gate);
  const root = env.doc.createElement("div");
  env.doc.body.appendChild(root);
  let atmosphere = null;
  const app = {
    gate,
    requests: 0, // requestLateNightMessage calls from the Desktop
    lateShown: 0, // onLateNightShown calls from the Atmosphere
    ghostHooks: 0, // onGhostCursorOpened calls
    resets: 0,
    glitchStarts: 0,
    ghostStarts: 0,
    destroyed: false,
  };
  const desktop = mountDesktop(root, {
    doc: env.doc,
    announce: () => {},
    runner: { status: "ready", run: () => Promise.resolve({ stdout: "" }), restart: () => Promise.resolve() },
    screen: () => ({ width: 1280, height: 720 }),
    loadProgress,
    saveProgress: saverFor(env),
    now: () => new Date(env.nowMs),
    isHidden: () => false,
    onVisibilityChange: () => () => {},
    noteKeystroke: () => gate.noteKeystroke(),
    // main.js resetToBoot tears the page down after a confirmed reset.
    onReset: () => {
      app.resets += 1;
      app.destroy();
    },
    fourthWall: true,
    isTyping: () => gate.isTyping(),
    requestLateNightMessage: () => {
      app.requests += 1;
      return atmosphere && atmosphere.requestLateNightMessage();
    },
    onGhostCursorOpened: () => {
      app.ghostHooks += 1;
    },
  });
  atmosphere = installAtmosphere({
    dimEl: desktop.dimEl,
    toastHost: desktop.toastHost,
    announce: () => {},
    doc: env.doc,
    onCalmModeChange,
    playSound: () => {},
    onLateNightShown: () => {
      app.lateShown += 1;
      desktop.recordLateNightShown();
    },
    isLateNightBlocked: () => desktop.isLateNightBlocked(),
  });
  // The fake DOM has no layout: give the Explorer_Icon a box, so the
  // Ghost_Cursor has a Ghost_Target.
  const icon = desktop.element.querySelector('.desktop-icon[data-app-id="explorer"]');
  if (icon) {
    icon.getBoundingClientRect = () => ({ left: 16, top: 16, width: 72, height: 80, right: 88, bottom: 96 });
  }
  app.desktop = desktop;
  app.atmosphere = atmosphere;
  app.root = root;
  app.glitched = false;
  app.ghostShown = false;
  // As the main.js desktop.destroy wrapper: atmosphere, then the Desktop.
  app.destroy = () => {
    if (app.destroyed) return;
    app.destroyed = true;
    atmosphere.destroy();
    desktop.destroy();
    root.remove();
  };
  env.apps.push(app);
  return app;
}

// "Reload": the current page goes away, a new one mounts from the store.
function reload(env, app) {
  app.destroy();
  return mountApp(env);
}

// Watches one app for effect starts (a Row_Name showing the Glitch_Name, a
// Ghost_Cursor_Element on screen), counting each start once.
function watch(app) {
  if (app.destroyed) return;
  const names = app.desktop.element.querySelectorAll(".explorer__name");
  const glitched = names.some((el) => el.textContent === GLITCH_NAME);
  if (glitched && !app.glitched) app.glitchStarts += 1;
  app.glitched = glitched;
  const ghost = app.desktop.element.querySelector(GHOST_SELECTOR) !== null;
  if (ghost && !app.ghostShown) app.ghostStarts += 1;
  app.ghostShown = ghost;
}

// Advances the virtual clock and the mocked timers together, in small steps.
function advance(env, ms) {
  for (let done = 0; done < ms; done += STEP_MS) {
    const step = Math.min(STEP_MS, ms - done);
    env.nowMs += step;
    mock.timers.tick(step);
    for (const app of env.apps) watch(app);
  }
}

// A Player_Input on the document (an Idle_Reset).
function input(env, type = "pointermove") {
  env.doc.dispatch(type, { type });
}

// A confirmed "Reset game" in the Start_Menu footer.
function resetGame(app) {
  app.desktop.element.querySelector(".reset-button").dispatch("click");
  app.desktop.element.querySelector(".reset-yes").dispatch("click");
}

// After "Reset game": the store is reset (calmMode only); the player then
// replays to `level` (chapter flags only, shownScareIds untouched).
function replayTo(level) {
  const fresh = loadProgress();
  saveProgress({ ...fresh, ...progressAt(level, { calmMode: fresh.calmMode }), shownScareIds: fresh.shownScareIds });
}

const lateToast = (app) => app.desktop.toastHost.querySelectorAll(".toast--message");
const windowIds = (app) => Object.keys(app.desktop.wm.getState().windows);

// ---- Late_Night_Message ------------------------------------------------------

test("lateNight: starts once, saves its Scare_Id once, and is not requested after a reload", (t) => {
  const env = setupEnv(t, { start: LATE_START, level: 0 });
  const app = mountApp(env);
  app.desktop.markShown();

  assert.equal(app.requests, 1);
  assert.equal(app.lateShown, 1);
  assert.equal(app.atmosphere.visibleToastKind(), "lateNight");
  assert.equal(lateToast(app).length, 1);
  // Saved once, before the start returned.
  assert.deepEqual(addsOf(env, "lateNight"), [{ added: ["lateNight"], ok: true }]);
  assert.deepEqual(storedIds(), ["lateNight"]);

  // A second Desktop_Shown_Event and later time start nothing more.
  app.desktop.markShown();
  advance(env, 10_000);
  assert.equal(app.requests, 1);
  assert.equal(app.lateShown, 1);
  assert.equal(addsOf(env, "lateNight").length, 1);

  // Reload at the same hour: no request, no toast, no save.
  const next = reload(env, app);
  next.desktop.markShown();
  advance(env, 10_000);
  assert.equal(next.requests, 0);
  assert.equal(next.lateShown, 0);
  assert.equal(next.atmosphere.visibleToastKind(), null);
  assert.equal(lateToast(next).length, 0);
  assert.equal(addsOf(env, "lateNight").length, 1);
  assert.deepEqual(storedIds(), ["lateNight"]);
});

test("lateNight: a failing save keeps it from repeating in the same Desktop", (t) => {
  const env = setupEnv(t, { start: LATE_START, level: 0 });
  const app = mountApp(env);
  env.failing = true;
  app.desktop.markShown();

  // The toast still shows; the one save attempt failed, so the store lacks it.
  assert.equal(app.lateShown, 1);
  assert.equal(lateToast(app).length, 1);
  assert.deepEqual(addsOf(env, "lateNight"), [{ added: ["lateNight"], ok: false }]);
  assert.deepEqual(storedIds(), []);

  // The Desktop keeps running: the toast closes at its timeout.
  advance(env, 8000);
  assert.equal(app.atmosphere.visibleToastKind(), null);

  // Storage works again: still no repeat and no late save in this Desktop.
  env.failing = false;
  app.desktop.markShown();
  input(env);
  advance(env, 10_000);
  assert.equal(app.requests, 1);
  assert.equal(app.lateShown, 1);
  assert.equal(lateToast(app).length, 0);
  assert.equal(addsOf(env, "lateNight").length, 1);
  // A later Desktop recordLateNightShown call (session id kept) saves nothing.
  app.desktop.recordLateNightShown();
  assert.equal(addsOf(env, "lateNight").length, 1);
  assert.deepEqual(storedIds(), []);
});

test('lateNight: after "Reset game" it may start again', (t) => {
  const env = setupEnv(t, { start: LATE_START, level: 0 });
  const app = mountApp(env);
  app.desktop.markShown();
  assert.deepEqual(storedIds(), ["lateNight"]);

  resetGame(app);
  assert.equal(app.resets, 1);
  assert.equal(app.destroyed, true);
  assert.deepEqual(storedIds(), [], "Reset clears shownScareIds (R8.15)");
  assert.equal(loadProgress().lastSeenAt, null);

  replayTo(0);
  const fresh = mountApp(env);
  fresh.desktop.markShown();
  assert.equal(fresh.requests, 1);
  assert.equal(fresh.lateShown, 1);
  assert.equal(fresh.atmosphere.visibleToastKind(), "lateNight");
  assert.equal(addsOf(env, "lateNight").length, 2);
  assert.deepEqual(storedIds(), ["lateNight"]);
});

// ---- File_Name_Glitch ----------------------------------------------------------

// Opens the File_Explorer and checks it lists an unlocked row.
function openExplorer(app) {
  app.desktop.openApp("explorer");
  const unlocked = app.desktop.element.querySelectorAll(".explorer__item")
    .filter((row) => row.classList.contains("explorer__item--unlocked"));
  assert.ok(unlocked.length > 0, "the Explorer lists an unlocked row");
}

// Several idle periods with the Explorer visible.
function idleRounds(env, rounds = 3) {
  for (let i = 0; i < rounds; i += 1) {
    input(env);
    advance(env, GLITCH_IDLE_MS + GLITCH_DURATION_MS);
  }
}

test("fileGlitch: starts once, saves its Scare_Id once, and does not start after a reload", (t) => {
  const env = setupEnv(t, { start: EVENING_START, level: 2 });
  const app = mountApp(env);
  app.desktop.markShown();
  openExplorer(app);
  input(env);

  advance(env, GLITCH_IDLE_MS);
  assert.equal(app.glitchStarts, 1);
  assert.equal(app.glitched, true);
  assert.deepEqual(addsOf(env, "fileGlitch"), [{ added: ["fileGlitch"], ok: true }]);
  assert.deepEqual(storedIds(), ["fileGlitch"]);

  advance(env, GLITCH_DURATION_MS);
  assert.equal(app.glitched, false, "the real name is back");
  idleRounds(env);
  assert.equal(app.glitchStarts, 1);
  assert.equal(addsOf(env, "fileGlitch").length, 1);

  // Reload with the saved Progress: the Explorer is visible and idle, no glitch.
  const next = reload(env, app);
  next.desktop.markShown();
  openExplorer(next);
  idleRounds(env);
  assert.equal(next.glitchStarts, 0);
  assert.equal(addsOf(env, "fileGlitch").length, 1);
  assert.deepEqual(storedIds(), ["fileGlitch"]);
});

test("fileGlitch: a failing save keeps it from repeating in the same Desktop", (t) => {
  const env = setupEnv(t, { start: EVENING_START, level: 2 });
  const app = mountApp(env);
  app.desktop.markShown();
  openExplorer(app);
  env.failing = true;
  input(env);

  advance(env, GLITCH_IDLE_MS);
  assert.equal(app.glitchStarts, 1);
  assert.deepEqual(addsOf(env, "fileGlitch"), [{ added: ["fileGlitch"], ok: false }]);
  assert.deepEqual(storedIds(), []);

  // The Fourth_Wall keeps running: the glitch ends on time.
  advance(env, GLITCH_DURATION_MS);
  assert.equal(app.glitched, false);

  env.failing = false;
  idleRounds(env, 4);
  assert.equal(app.glitchStarts, 1);
  assert.equal(addsOf(env, "fileGlitch").length, 1);
  assert.deepEqual(storedIds(), []);
});

test('fileGlitch: after "Reset game" it may start again', (t) => {
  const env = setupEnv(t, { start: EVENING_START, level: 2 });
  const app = mountApp(env);
  app.desktop.markShown();
  openExplorer(app);
  input(env);
  advance(env, GLITCH_IDLE_MS + GLITCH_DURATION_MS);
  assert.equal(app.glitchStarts, 1);
  assert.deepEqual(storedIds(), ["fileGlitch"]);

  resetGame(app);
  assert.equal(app.resets, 1);
  assert.equal(app.destroyed, true);
  assert.deepEqual(storedIds(), []);

  replayTo(2);
  const fresh = mountApp(env);
  fresh.desktop.markShown();
  openExplorer(fresh);
  input(env);
  advance(env, GLITCH_IDLE_MS);
  assert.equal(fresh.glitchStarts, 1);
  assert.equal(addsOf(env, "fileGlitch").length, 2);
  assert.deepEqual(storedIds(), ["fileGlitch"]);
});

// ---- Ghost_Cursor ----------------------------------------------------------------

test("ghostCursor: starts once, saves its Scare_Id once, and does not start after a reload", (t) => {
  const env = setupEnv(t, { start: EVENING_START, level: 4 });
  const app = mountApp(env);
  app.desktop.markShown();
  input(env);

  advance(env, GHOST_RUN_MS);
  assert.equal(app.ghostStarts, 1);
  assert.equal(app.ghostShown, false, "the element is gone after note.txt opened");
  assert.ok(windowIds(app).includes(NOTE_WINDOW), "note.txt opened through the Desktop");
  assert.equal(app.ghostHooks, 1);
  assert.deepEqual(addsOf(env, "ghostCursor"), [{ added: ["ghostCursor"], ok: true }]);
  assert.deepEqual(storedIds(), ["ghostCursor"]);

  // Close note.txt and stay idle again: no second attempt.
  app.desktop.wm.close(NOTE_WINDOW);
  input(env);
  advance(env, GHOST_RUN_MS * 2);
  assert.equal(app.ghostStarts, 1);
  assert.equal(app.ghostHooks, 1);
  assert.equal(windowIds(app).includes(NOTE_WINDOW), false);
  assert.equal(addsOf(env, "ghostCursor").length, 1);

  // Reload with the saved Progress: no attempt, no window, no hook.
  const next = reload(env, app);
  next.desktop.markShown();
  input(env);
  advance(env, GHOST_RUN_MS * 2);
  assert.equal(next.ghostStarts, 0);
  assert.equal(next.ghostHooks, 0);
  assert.equal(windowIds(next).includes(NOTE_WINDOW), false);
  assert.equal(addsOf(env, "ghostCursor").length, 1);
  assert.deepEqual(storedIds(), ["ghostCursor"]);
});

test("ghostCursor: a failing save keeps it from repeating in the same Desktop", (t) => {
  const env = setupEnv(t, { start: EVENING_START, level: 4 });
  const app = mountApp(env);
  app.desktop.markShown();
  env.failing = true;
  input(env);

  advance(env, GHOST_RUN_MS);
  assert.equal(app.ghostStarts, 1);
  assert.ok(windowIds(app).includes(NOTE_WINDOW));
  // The hook still fires after the failing save: the Fourth_Wall keeps running.
  assert.equal(app.ghostHooks, 1);
  assert.deepEqual(addsOf(env, "ghostCursor"), [{ added: ["ghostCursor"], ok: false }]);
  assert.deepEqual(storedIds(), []);

  env.failing = false;
  app.desktop.wm.close(NOTE_WINDOW);
  input(env);
  advance(env, GHOST_RUN_MS * 2);
  assert.equal(app.ghostStarts, 1);
  assert.equal(app.ghostHooks, 1);
  assert.equal(windowIds(app).includes(NOTE_WINDOW), false);
  assert.equal(addsOf(env, "ghostCursor").length, 1);
  assert.deepEqual(storedIds(), []);
});

test('ghostCursor: after "Reset game" it may start again', (t) => {
  const env = setupEnv(t, { start: EVENING_START, level: 4 });
  const app = mountApp(env);
  app.desktop.markShown();
  input(env);
  advance(env, GHOST_RUN_MS);
  assert.equal(app.ghostHooks, 1);
  assert.deepEqual(storedIds(), ["ghostCursor"]);

  resetGame(app);
  assert.equal(app.resets, 1);
  assert.equal(app.destroyed, true);
  assert.deepEqual(storedIds(), []);

  replayTo(4);
  const fresh = mountApp(env);
  fresh.desktop.markShown();
  input(env);
  advance(env, GHOST_RUN_MS);
  assert.equal(fresh.ghostStarts, 1);
  assert.equal(fresh.ghostHooks, 1);
  assert.ok(windowIds(fresh).includes(NOTE_WINDOW));
  assert.equal(addsOf(env, "ghostCursor").length, 2);
  assert.deepEqual(storedIds(), ["ghostCursor"]);
});
