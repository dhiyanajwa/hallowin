// Fourth wall task 7.5: recording a shown Late_Night_Message (R1.10, R1.11,
// R4.7, R4.8, R12.2e).
//
// A real Desktop with `fourthWall: true` and a real Atmosphere, wired as in
// src/main.js (mountRealDesktop, then installAtmosphere, then markShown), on
// tests/fakeDom.js with mocked setTimeout, a real Scare_Gate on a virtual
// clock, a fixed local-time Clock at 01:00, and a fake Progress_Store
// (tests/thoughtSim.js createFakeStore) behind the Desktop's
// loadProgress / saveProgress.
//
// hasShown('lateNight') is not exposed by the Desktop, so it is observed
// indirectly:
//   - desktop.recordLateNightShown() saves a shownScareIds patch only while
//     'lateNight' is not in the Session_Scare_Ids (the same list hasShown reads);
//   - a new Desktop from the saved Progress at the same hour requests the
//     Late_Night_Message only while the stored shownScareIds lacks 'lateNight'.

import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { mountDesktop } from "../src/os/desktop.js";
import {
  installAtmosphere,
  RETRY_DELAY_MS,
  TOAST_TIMEOUT_MS,
} from "../src/os/atmosphere.js";
import { createScareGate, setScareGate, clearScares } from "../src/game/scares.js";
import { defaultProgress } from "../src/game/progress.js";
import { LATE_NIGHT_MESSAGE } from "../src/game/fourthWallRules.js";
import { makeDoc } from "./fakeDom.js";
import { createFakeStore } from "./thoughtSim.js";

// 2024-10-31 01:00 local time: inside the Late_Night_Window (00:00 to 03:59).
const LATE_NIGHT = () => new Date(2024, 9, 31, 1, 0, 0);
const LATE_ANNOUNCEMENT = `n_corvin: ${LATE_NIGHT_MESSAGE}`;

// ---- fixture -----------------------------------------------------------------

// Shared state for one test: the mocked timers, the gate clock, the store.
function createWorld({ initial = defaultProgress() } = {}) {
  mock.timers.enable({ apis: ["setTimeout"] });
  const prevDocument = globalThis.document;
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;

  const world = {
    doc,
    gateNow: 10_000_000, // virtual ms for the Scare_Gate's typing window
    store: createFakeStore({ initial }),
    desktops: [],
    gate: null,
  };
  // Advances the mocked timers and the gate clock together.
  world.advance = (ms) => {
    world.gateNow += ms;
    mock.timers.tick(ms);
  };
  world.teardown = () => {
    for (const s of world.desktops) {
      try {
        s.destroy();
      } catch {
        // already gone
      }
    }
    clearScares();
    mock.timers.reset();
    globalThis.document = prevDocument;
  };
  return world;
}

// One page load: a new Scare_Gate, a Desktop and an Atmosphere wired as in
// src/main.js. Does not call markShown (each test decides when).
function mountShell(world) {
  const { doc, store } = world;
  const gate = createScareGate({ now: () => world.gateNow, isCalmMode: () => false });
  setScareGate(gate);
  world.gate = gate;

  const root = doc.createElement("div");
  doc.body.appendChild(root);
  const s = {
    gate,
    requests: 0, // requestLateNightMessage calls from the Desktop
    shownCalls: 0, // onLateNightShown calls from the Atmosphere
    announced: [],
    sounds: 0,
  };
  let atmosphere = null;
  const desktop = mountDesktop(root, {
    doc,
    runner: { status: "ready", run: () => Promise.resolve({ stdout: "" }), restart: () => Promise.resolve() },
    loadProgress: () => store.load(),
    saveProgress: store.saverFor("desktop"),
    playSuccessChime: () => {},
    screen: () => ({ width: 1280, height: 720 }),
    renderers: { notes: () => {} },
    announce: (text) => s.announced.push(text),
    now: LATE_NIGHT,
    isHidden: () => false,
    onVisibilityChange: () => () => {},
    onCalmModeChange: () => () => {},
    isCalmMode: () => false,
    // As in src/main.js.
    fourthWall: true,
    isTyping: () => gate.isTyping(),
    requestLateNightMessage: () => {
      s.requests += 1;
      return atmosphere && atmosphere.requestLateNightMessage();
    },
  });
  atmosphere = installAtmosphere({
    dimEl: desktop.dimEl,
    toastHost: desktop.toastHost,
    doc,
    announce: (text) => s.announced.push(text),
    onCalmModeChange: () => () => {},
    playSound: () => {
      s.sounds += 1;
    },
    // As in src/main.js.
    onLateNightShown: () => {
      s.shownCalls += 1;
      desktop.recordLateNightShown();
    },
    isLateNightBlocked: () => desktop.isLateNightBlocked(),
  });
  // Same teardown order as the src/main.js destroy wrapper.
  s.destroy = () => {
    atmosphere.destroy();
    desktop.destroy();
  };
  s.desktop = desktop;
  s.atmosphere = atmosphere;
  world.desktops.push(s);
  return s;
}

// Runs a test body with a fresh world and always tears it down.
const withWorld = (fn, opts) => async () => {
  const world = createWorld(opts);
  try {
    await fn(world);
  } finally {
    world.teardown();
  }
};

// ---- helpers -----------------------------------------------------------------

const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
// Store saves whose effective patch touches shownScareIds.
const scareSaves = (world) => world.store.saves.filter((r) => has(r.patch, "shownScareIds"));
const toasts = (s) => s.desktop.toastHost.children.filter((el) => el.classList.contains("toast"));
const lateNightToasts = (s) =>
  toasts(s).filter((el) => {
    const text = el.querySelector(".toast__text");
    return text && text.textContent === LATE_NIGHT_MESSAGE;
  });

// Indirect hasShown('lateNight'): a forwarded record saves a shownScareIds
// patch only when 'lateNight' is not yet in the Session_Scare_Ids.
function probeHasShown(world, s) {
  const before = world.store.saves.length;
  s.desktop.recordLateNightShown();
  const added = world.store.saves.slice(before).filter((r) => has(r.patch, "shownScareIds"));
  return added.length === 0;
}

// ---- Shown -------------------------------------------------------------------

test(
  "shown: the toast mounts, onLateNightShown runs once, and lateNight is saved exactly once",
  withWorld((world) => {
    const s = mountShell(world);
    const savesBefore = world.store.saves.length;
    s.desktop.markShown();

    assert.equal(s.requests, 1);
    assert.equal(s.atmosphere.visibleToastKind(), "lateNight");
    assert.equal(lateNightToasts(s).length, 1);
    assert.deepEqual(s.announced, [LATE_ANNOUNCEMENT]);
    assert.equal(s.shownCalls, 1);

    // The store received { shownScareIds: ['lateNight'] } once, and nothing else
    // was saved by the Desktop_Shown_Event.
    const after = world.store.saves.slice(savesBefore);
    assert.equal(after.length, 1);
    assert.equal(after[0].ok, true);
    assert.deepEqual(after[0].patch, { shownScareIds: ["lateNight"] });
    assert.deepEqual(world.store.peek().shownScareIds, ["lateNight"]);
    assert.equal(scareSaves(world).length, 1);

    // hasShown('lateNight') is true: a second record saves nothing.
    assert.equal(probeHasShown(world, s), true);
    assert.equal(scareSaves(world).length, 1);

    // The toast closing later records nothing more.
    world.advance(TOAST_TIMEOUT_MS);
    assert.equal(s.atmosphere.visibleToastKind(), null);
    assert.equal(s.shownCalls, 1);
    assert.equal(scareSaves(world).length, 1);
  }),
);

test(
  "reload after shown: a new Desktop from the saved Progress at the same hour makes no request",
  withWorld((world) => {
    const first = mountShell(world);
    first.desktop.markShown();
    assert.equal(first.shownCalls, 1);
    assert.deepEqual(world.store.peek().shownScareIds, ["lateNight"]);

    first.destroy(); // page unload
    const second = mountShell(world);
    second.desktop.markShown();

    assert.equal(second.requests, 0);
    assert.equal(second.shownCalls, 0);
    assert.equal(toasts(second).length, 0);
    assert.equal(second.atmosphere.visibleToastKind(), null);
    assert.equal(scareSaves(world).length, 1);
    // The reloaded Fourth_Wall read 'lateNight' from the stored shownScareIds.
    assert.equal(probeHasShown(world, second), true);
  }),
);

// ---- Dropped -------------------------------------------------------------------

// Checks the "nothing recorded" outcome of a dropped Late_Night_Message, then
// a reload from the saved Progress at the same hour, which requests it again.
function assertDropped(world, s, { expectedKind = null } = {}) {
  assert.equal(s.requests, 1, "the Desktop requested the Late_Night_Message");
  assert.equal(lateNightToasts(s).length, 0, "no Late_Night_Message toast");
  assert.equal(s.atmosphere.visibleToastKind(), expectedKind);
  assert.equal(s.announced.includes(LATE_ANNOUNCEMENT), false);
  assert.equal(s.shownCalls, 0, "onLateNightShown not called");
  assert.equal(scareSaves(world).length, 0, "no shownScareIds patch saved");
  assert.deepEqual(world.store.peek().shownScareIds, []);

  // hasShown('lateNight') is false on this Desktop.
  assert.equal(probeHasShownFalse(world, s), true, "lateNight not in the Session_Scare_Ids");

  // A reload from the saved Progress still requests it: nothing was stored.
  s.destroy();
  const next = mountShell(world);
  next.desktop.markShown();
  assert.equal(next.requests, 1, "a reload at the same hour requests again");
}

test(
  "dropped while another Atmosphere Toast is visible: nothing mounts or records",
  withWorld((world) => {
    const s = mountShell(world);
    assert.equal(s.atmosphere.requestWallpaperScare(), true);
    assert.equal(s.atmosphere.visibleToastKind(), "wallpaper");
    const soundsBefore = s.sounds;

    s.desktop.markShown();

    assert.equal(toasts(s).length, 1, "only the Wallpaper toast");
    assert.equal(s.sounds, soundsBefore, "no second sound");
    assertDropped(world, s, { expectedKind: "wallpaper" });
  }),
);

test(
  "dropped while a Desktop_Dialog is open: nothing mounts or records",
  withWorld((world) => {
    const s = mountShell(world);
    const route = s.desktop.openFile("messages.db"); // Not_Available_Dialog at level 0
    assert.equal(route.kind, "unavailable");
    assert.equal(s.desktop.dialogLayer.querySelectorAll(".unlock-dialog").length, 1);
    assert.equal(s.desktop.isLateNightBlocked(), true);
    const announcedBefore = s.announced.length;

    s.desktop.markShown();

    assert.equal(toasts(s).length, 0);
    assert.equal(s.sounds, 0);
    assert.equal(s.announced.length, announcedBefore);
    assertDropped(world, s);
  }),
);

test(
  "dropped after a typing block whose one retry is also blocked: nothing mounts or records",
  withWorld((world) => {
    const s = mountShell(world);
    s.gate.noteKeystroke(); // the player is typing at the Desktop_Shown_Event
    s.desktop.markShown();
    assert.equal(s.requests, 1);
    assert.equal(toasts(s).length, 0);

    world.advance(RETRY_DELAY_MS - 50);
    s.gate.noteKeystroke(); // still typing when the retry runs
    world.advance(50);
    assert.equal(toasts(s).length, 0);

    world.advance(60_000); // no second retry
    assert.equal(toasts(s).length, 0);
    assert.equal(s.sounds, 0);
    assert.equal(s.requests, 1);
    assertDropped(world, s);
  }),
);

// Indirect hasShown('lateNight') === false: a forwarded record saves a
// shownScareIds patch. The probe's save is undone in the store (its records
// and the stored Progress), so the later "nothing saved" checks see only what
// the Late_Night_Message flow itself saved.
function probeHasShownFalse(world, s) {
  const raw = world.store.raw();
  const before = world.store.saves.length;
  s.desktop.recordLateNightShown();
  const added = world.store.saves.slice(before);
  const saved = added.some((r) => has(r.patch, "shownScareIds"));
  // Undo the probe: restore the stored Progress and drop its save records.
  world.store.saves.splice(before);
  world.store.setRaw(raw);
  return saved;
}
