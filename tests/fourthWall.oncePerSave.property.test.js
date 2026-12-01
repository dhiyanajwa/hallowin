// Feature: hallowin-fourth-wall, Property 2: Each once-only scare starts at most once per save
// **Validates: Requirements 1.10, 1.11, 1.12, 3.10, 4.8, 6.6**
//
// Random timelines are replayed on the real Desktop (mountDesktop with
// fourthWall: true) plus a real Atmosphere, wired as in src/main.js
// (requestLateNightMessage, onLateNightShown -> desktop.recordLateNightShown(),
// isLateNightBlocked), on tests/fakeDom.js with mocked timers, a stubbed
// localStorage behind the real loadProgress / saveProgress, and a real
// Scare_Gate on a virtual clock. Events: time advances, Player_Input, Code_Box
// keystrokes, Desktop_Shown_Events, failing / working saves, reloads and
// "Reset game" (each mounting a new Desktop at a late-night or evening hour),
// Explorer open / close, Desktop_Dialog open / close, visibility changes, and
// a Wallpaper_Scare request (another Atmosphere Toast).
//
// Starts are observed directly:
//   - lateNight:   the Late_Night_Message toast mounts (onLateNightShown runs);
//   - fileGlitch:  a Row_Name shows the Glitch_Name (rising edge);
//   - ghostCursor: the Ghost_Cursor opened note.txt (onGhostCursorOpened).
//
// The model: "per save" means between Resets. Each Desktop starts with the
// Session_Scare_Ids it can read, which are exactly the ids the store holds at
// mount (modelled as `model.stored`), and adds every id it starts. A start of
// an id already in that set fails the property. A start saves its id once,
// right away; the save persists only while saves work. So an id whose save
// failed may start again after a reload, never within the same Desktop, and
// never after a successful save until "Reset game". For lateNight, the one
// save happens inside onLateNightShown's call to recordLateNightShown(), and
// no other save (gate-blocked or dropped requests included) ever adds it.
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { mountDesktop } from "../src/os/desktop.js";
import { installAtmosphere } from "../src/os/atmosphere.js";
import { isCalmMode, onCalmModeChange, applyCalmMode } from "../src/os/controls.js";
import { createScareGate, setScareGate, clearScares } from "../src/game/scares.js";
import {
  SCARE_IDS,
  defaultProgress,
  loadProgress,
  saveProgress,
  normalizeShownScareIds,
} from "../src/game/progress.js";
import { GLITCH_NAME, isLateNightHour } from "../src/game/fourthWallRules.js";
import { makeDoc } from "./fakeDom.js";

const STEP_MS = 100; // tick step: well under the 400 ms Glitch_Duration
const EXPLORER_WINDOW = "app:explorer";
const CHAPTER_FLAGS = [
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
];
// A file that opens the Not_Available_Dialog at each Chapter_Level (none at 6).
const UNAVAILABLE_AT = ["messages.db", "contacts.zip", "Private/", "door_log.csv", "trace.exe"];

// Progress after the tutorial with chapters 1..level complete.
function progressAt(level, extra = {}) {
  const out = { ...defaultProgress(), tutorialComplete: true, ...extra };
  CHAPTER_FLAGS.forEach((key, i) => {
    out[key] = i < level;
  });
  return out;
}

const has = (list, id) => list.includes(id);
const storedIds = () => normalizeShownScareIds(loadProgress().shownScareIds);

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

// ---- fixture -----------------------------------------------------------------

// One run's world: fake page, stubbed store, mocked timers, and the model.
function createEnv(config) {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const restoreStorage = stubStorage();
  const prevDocument = globalThis.document;
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  saveProgress(progressAt(config.level, { shownScareIds: config.initialIds }));

  const env = {
    doc,
    level: config.level,
    day: 0,
    nowMs: 0,
    hidden: false,
    failing: false,
    inLateCall: false, // true inside onLateNightShown -> recordLateNightShown()
    saves: [], // one entry per Desktop save: { added, ok, inLate }
    pending: [], // observed starts not yet checked: { app, id, ... }
    apps: [],
    app: null,
    model: {
      stored: normalizeShownScareIds(config.initialIds), // ids the store holds
      epoch: 0, // number of Resets so far
      attempts: { fileGlitch: [], lateNight: [], ghostCursor: [] }, // expected save oks
      lastStartEpoch: {}, // id -> epoch of its last start
    },
    stats: { starts: {}, afterFailedSave: 0, afterReset: 0, lateDropped: 0 },
  };
  env.teardown = () => {
    for (const app of env.apps) app.destroy();
    clearScares();
    applyCalmMode(false);
    mock.timers.reset();
    restoreStorage();
    globalThis.document = prevDocument;
  };
  return env;
}

// The clock for a new page load: the next day, at 01:00 (late) or 20:00.
// Always moves forward, so the Scare_Gate's typing window stays sane.
function setClock(env, late) {
  env.day += 1;
  env.nowMs = new Date(2024, 9, 30 + env.day, late ? 1 : 20, 0, 0, 0).getTime();
}

// The Desktop's injected save: records which Scare_Ids each save adds to the
// store, and throws while env.failing is set (storage blocked).
function saverFor(env) {
  return (progress) => {
    const before = storedIds();
    const after = normalizeShownScareIds(progress && progress.shownScareIds);
    const added = after.filter((id) => !before.includes(id));
    env.saves.push({ added, ok: !env.failing, inLate: env.inLateCall });
    if (env.failing) throw new Error("storage blocked (test)");
    saveProgress(progress);
  };
}

// One page load: a Scare_Gate, the real Desktop, and the Atmosphere, wired as
// in src/main.js. The Session_Scare_Ids it may read are the stored ids.
function mountApp(env, { show }) {
  const gate = createScareGate({ now: () => env.nowMs, isCalmMode });
  setScareGate(gate);
  const root = env.doc.createElement("div");
  env.doc.body.appendChild(root);
  const visListeners = new Set();
  let atmosphere = null;
  const app = {
    gate,
    session: new Set(env.model.stored), // model of the Session_Scare_Ids
    requests: 0, // requestLateNightMessage calls from the Desktop
    lateShown: 0, // onLateNightShown calls from the Atmosphere
    shown: false, // markShown called
    explorerOpen: false,
    glitched: false,
    destroyed: false,
    resets: 0,
    visListeners,
  };
  const desktop = mountDesktop(root, {
    doc: env.doc,
    announce: () => {},
    runner: { status: "ready", run: () => Promise.resolve({ stdout: "" }), restart: () => Promise.resolve() },
    screen: () => ({ width: 1280, height: 720 }),
    loadProgress,
    saveProgress: saverFor(env),
    now: () => new Date(env.nowMs),
    isHidden: () => env.hidden,
    onVisibilityChange: (fn) => {
      visListeners.add(fn);
      return () => visListeners.delete(fn);
    },
    noteKeystroke: () => gate.noteKeystroke(),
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
    // Errors in hooks are swallowed by the Desktop: checks run later in sync().
    onGhostCursorOpened: () => {
      env.pending.push({ app, id: "ghostCursor", saveIndex: env.saves.length });
    },
  });
  atmosphere = installAtmosphere({
    dimEl: desktop.dimEl,
    toastHost: desktop.toastHost,
    announce: () => {},
    doc: env.doc,
    onCalmModeChange,
    playSound: () => {},
    // As src/main.js: forward to desktop.recordLateNightShown(). The
    // Atmosphere swallows errors here, so checks run later in sync().
    onLateNightShown: () => {
      app.lateShown += 1;
      const from = env.saves.length;
      const toastUp = atmosphere.visibleToastKind() === "lateNight";
      env.inLateCall = true;
      try {
        desktop.recordLateNightShown();
      } finally {
        env.inLateCall = false;
      }
      env.pending.push({ app, id: "lateNight", from, to: env.saves.length, toastUp });
    },
    isLateNightBlocked: () => desktop.isLateNightBlocked(),
  });
  // The fake DOM has no layout: give the Explorer_Icon a box (Ghost_Target).
  const icon = desktop.element.querySelector('.desktop-icon[data-app-id="explorer"]');
  if (icon) {
    icon.getBoundingClientRect = () => ({ left: 16, top: 16, width: 72, height: 80, right: 88, bottom: 96 });
  }
  app.desktop = desktop;
  app.atmosphere = atmosphere;
  // As the main.js desktop.destroy wrapper: atmosphere, then the Desktop.
  app.destroy = () => {
    if (app.destroyed) return;
    app.destroyed = true;
    env.stats.lateDropped += app.requests - app.lateShown;
    atmosphere.destroy();
    desktop.destroy();
    root.remove();
  };
  env.apps.push(app);
  env.app = app;
  if (show) markShown(env, app);
  return app;
}

// A Desktop_Shown_Event. The Desktop requests the Late_Night_Message only at
// its first one, at a late-night hour, with lateNight not in the session.
function markShown(env, app) {
  const expect = !app.shown &&
    isLateNightHour(new Date(env.nowMs).getHours()) &&
    !app.session.has("lateNight");
  const before = app.requests;
  app.desktop.markShown();
  app.shown = true;
  assert.equal(app.requests - before, expect ? 1 : 0, "Late_Night_Message request at the Desktop_Shown_Event");
}

// Rising edge of a Row_Name showing the Glitch_Name: one fileGlitch start.
function watchGlitch(env, app) {
  if (app.destroyed || !app.explorerOpen) {
    app.glitched = false;
    return;
  }
  const names = app.desktop.element.querySelectorAll(".explorer__name");
  const glitched = names.some((el) => el.textContent === GLITCH_NAME);
  if (glitched && !app.glitched) env.pending.push({ app, id: "fileGlitch" });
  app.glitched = glitched;
}

// Advances the virtual clock and the mocked timers together, in small steps,
// checking after each step.
function advance(env, ms, where) {
  for (let done = 0; done < ms; done += STEP_MS) {
    const step = Math.min(STEP_MS, ms - done);
    env.nowMs += step;
    mock.timers.tick(step);
    sync(env, `${where} +${done + step}ms`);
  }
}

// Checks every observed start against the model, then the saves and the store.
function sync(env, where) {
  watchGlitch(env, env.app);
  const { model } = env;
  for (const p of env.pending.splice(0)) {
    const { app, id } = p;
    assert.equal(app.session.has(id), false, `${id} started again in the same save: ${where}`);
    app.session.add(id);
    const ok = !env.failing;
    model.attempts[id].push(ok);
    if (ok) model.stored.push(id);

    if (id === "lateNight") {
      // R4.8: recorded inside onLateNightShown's recordLateNightShown() call,
      // while the toast is up, by exactly one save of { shownScareIds: ['lateNight'] }.
      assert.equal(p.toastUp, true, `lateNight toast mounted: ${where}`);
      const inCall = env.saves.slice(p.from, p.to).filter((s) => has(s.added, "lateNight"));
      assert.equal(inCall.length, 1, `one lateNight save inside recordLateNightShown(): ${where}`);
    }
    if (id === "ghostCursor") {
      // R6.6: ghostCursor was saved right before the hook fired.
      const last = env.saves[p.saveIndex - 1];
      assert.ok(last && has(last.added, "ghostCursor"), `ghostCursor saved before the hook: ${where}`);
    }

    env.stats.starts[id] = (env.stats.starts[id] || 0) + 1;
    const prev = model.lastStartEpoch[id];
    if (prev === model.epoch) env.stats.afterFailedSave += 1;
    else if (prev !== undefined) env.stats.afterReset += 1;
    model.lastStartEpoch[id] = model.epoch;
  }

  // R1.10, R1.12: each start made exactly one save attempt of its id, and no
  // other save ever added a Scare_Id. lateNight only from recordLateNightShown().
  for (const id of SCARE_IDS) {
    const actual = env.saves.filter((s) => has(s.added, id));
    assert.deepEqual(actual.map((s) => s.ok), model.attempts[id], `${id} save attempts: ${where}`);
    if (id === "lateNight") {
      assert.ok(actual.every((s) => s.inLate), `lateNight saved only from onLateNightShown: ${where}`);
    }
  }
  // Recorded in shownScareIds exactly once per save, in start order.
  assert.deepEqual(storedIds(), model.stored, `stored shownScareIds: ${where}`);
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

const openDialog = (app) => app.desktop.dialogLayer.querySelector(".unlock-dialog__close");

// Applies one timeline event.
function apply(env, event, where) {
  const app = env.app;
  switch (event.type) {
    case "advance":
      advance(env, event.ms, where);
      break;
    case "input":
      env.doc.dispatch(event.kind, { type: event.kind });
      break;
    case "typing":
      app.gate.noteKeystroke();
      break;
    case "shown":
      markShown(env, app);
      break;
    case "failSave":
      env.failing = event.on;
      break;
    case "reload":
      app.destroy();
      setClock(env, event.late);
      mountApp(env, { show: event.show });
      break;
    case "reset": {
      resetGame(app);
      assert.equal(app.resets, 1, "the confirmed reset ran onReset");
      assert.equal(app.destroyed, true, "the reset tore the page down");
      assert.deepEqual(storedIds(), [], "Reset clears shownScareIds");
      env.model.stored = [];
      env.model.epoch += 1;
      replayTo(env.level);
      setClock(env, event.late);
      mountApp(env, { show: event.show });
      break;
    }
    case "explorer":
      if (event.open) {
        app.desktop.openApp("explorer");
        app.explorerOpen = Object.keys(app.desktop.wm.getState().windows).includes(EXPLORER_WINDOW);
      } else if (app.explorerOpen) {
        app.desktop.wm.close(EXPLORER_WINDOW);
        app.explorerOpen = false;
      }
      break;
    case "dialog":
      if (event.open) {
        if (env.level < UNAVAILABLE_AT.length && !openDialog(app)) {
          const route = app.desktop.openFile(UNAVAILABLE_AT[env.level]);
          assert.equal(route.kind, "unavailable");
        }
      } else {
        const close = openDialog(app);
        if (close) close.dispatch("click");
      }
      break;
    case "visibility":
      if (env.hidden !== event.hidden) {
        env.hidden = event.hidden;
        for (const fn of [...app.visListeners]) fn(event.hidden);
      }
      break;
    case "wallpaper":
      app.atmosphere.requestWallpaperScare();
      break;
    default:
      throw new Error(`unknown event ${event.type}`);
  }
}

// ---- generators ------------------------------------------------------------

const configArb = fc.record({
  level: fc.constantFrom(0, 1, 2, 2, 3, 4, 4, 6, 6),
  initialIds: fc.oneof(
    { weight: 3, arbitrary: fc.constant([]) },
    { weight: 1, arbitrary: fc.shuffledSubarray([...SCARE_IDS]) },
  ),
  late: fc.constantFrom(true, true, false),
  show: fc.constantFrom(true, true, false),
});

const pageLoadArb = (type) => fc.record({
  type: fc.constant(type),
  late: fc.constantFrom(true, true, false),
  show: fc.constantFrom(true, true, false),
});

const eventArb = fc.oneof(
  // Steps near the typing retry (3100), Glitch_Idle_Time (3000), Toast timeout (8000).
  { weight: 6, arbitrary: fc.record({ type: fc.constant("advance"), ms: fc.constantFrom(100, 500, 1000, 3000, 3100, 3500, 8000) }) },
  // A full Ghost_Idle_Time, drift, and pause.
  { weight: 2, arbitrary: fc.record({ type: fc.constant("advance"), ms: fc.constant(23000) }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constant("input"), kind: fc.constantFrom("pointermove", "keydown", "wheel") }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("typing") }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("shown") }) },
  { weight: 3, arbitrary: fc.record({ type: fc.constant("failSave"), on: fc.boolean() }) },
  { weight: 3, arbitrary: pageLoadArb("reload") },
  { weight: 1, arbitrary: pageLoadArb("reset") },
  { weight: 2, arbitrary: fc.record({ type: fc.constant("explorer"), open: fc.constantFrom(true, true, false) }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("dialog"), open: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("visibility"), hidden: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("wallpaper") }) },
);

const timelineArb = fc.array(eventArb, { minLength: 4, maxLength: 30, size: "medium" });

// ---- property ----------------------------------------------------------------

test("Property 2: each once-only scare starts at most once per save", () => {
  const totals = { starts: {}, afterFailedSave: 0, afterReset: 0, lateDropped: 0 };

  fc.assert(
    fc.property(configArb, timelineArb, (config, events) => {
      const env = createEnv(config);
      try {
        setClock(env, config.late);
        mountApp(env, { show: config.show });
        sync(env, "mount");
        events.forEach((event, i) => {
          const where = `event ${i} ${JSON.stringify(event)}`;
          apply(env, event, where);
          sync(env, where);
        });
        // Let pending timers on the last Desktop run, checked like every step.
        advance(env, 10_000, "final");
        env.app.destroy();

        for (const [id, n] of Object.entries(env.stats.starts)) {
          totals.starts[id] = (totals.starts[id] || 0) + n;
        }
        totals.afterFailedSave += env.stats.afterFailedSave;
        totals.afterReset += env.stats.afterReset;
        totals.lateDropped += env.stats.lateDropped;
      } finally {
        env.teardown();
      }
    }),
    { numRuns: 100 },
  );

  // The generators reach every scare, a restart after a failed save and a
  // reload, a restart after "Reset game", and a dropped Late_Night_Message.
  for (const id of SCARE_IDS) assert.ok(totals.starts[id] > 0, `some run started ${id}`);
  assert.ok(totals.afterFailedSave > 0, "some id started again after a failed save and a reload");
  assert.ok(totals.afterReset > 0, "some id started again after Reset game");
  assert.ok(totals.lateDropped > 0, "some Late_Night_Message request was dropped or gate-blocked");
});
