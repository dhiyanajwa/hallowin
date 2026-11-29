import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeDoc } from "./fakeDom.js";
import {
  createScareGate,
  setScareGate,
  clearScares,
} from "../src/game/scares.js";
import {
  installAtmosphere,
  TOAST_TEXT,
  TOAST_TIMEOUT_MS,
  RETRY_DELAY_MS,
  CORVIN_SENDER,
  CORVIN_MESSAGE,
  CORVIN_ANNOUNCEMENT,
} from "../src/os/atmosphere.js";

// Requirements 5.2-5.11, 5.13-5.15, 13.2: Corvin_Message_Toast in the Atmosphere.

beforeEach(() => clearScares());

// Fake DOM, real Scare_Gate, and a fake clock with injected timers.
function setup() {
  const doc = makeDoc();
  const sounds = [];
  const changes = [];
  const announced = [];
  const dimEl = doc.createElement("div");
  const toastHost = doc.createElement("div");
  let clock = 10_000_000;
  let nextId = 1;
  const timers = new Map();
  let calm = false;
  const calmListeners = new Set();
  const gate = createScareGate({ now: () => clock, isCalmMode: () => calm });
  setScareGate(gate);
  const atm = installAtmosphere({
    dimEl,
    toastHost,
    doc,
    announce: (t) => announced.push(t),
    playSound: () => sounds.push(clock),
    onToastChange: (v) => changes.push(v),
    setTimer: (fn, ms) => {
      const id = nextId++;
      timers.set(id, { fn, at: clock + ms });
      return id;
    },
    clearTimer: (id) => timers.delete(id),
    onCalmModeChange: (fn) => {
      calmListeners.add(fn);
      return () => calmListeners.delete(fn);
    },
  });
  // Run due timers in time order up to `clock + ms`.
  function advance(ms) {
    const end = clock + ms;
    for (;;) {
      const due = [...timers.entries()]
        .filter(([, t]) => t.at <= end)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]);
      clock = Math.max(clock, due[1].at);
      due[1].fn();
    }
    clock = end;
  }
  function setCalm(on) {
    calm = on;
    calmListeners.forEach((fn) => fn(on));
  }
  return {
    atm, gate, dimEl, toastHost, announced, changes, sounds, timers, advance, setCalm,
    toasts: () => toastHost.children.length,
    toast: () => toastHost.children[0] || null,
    corvinToasts: () => toastHost.querySelectorAll(".toast--message").length,
    dimmed: () => dimEl.classList.contains("is-dimmed"),
  };
}

// True when no dim class or dim element exists anywhere in the host or overlay.
function hasNoDimming(s) {
  const all = [s.dimEl, s.toastHost, ...s.toastHost.descendants()];
  return all.every((el) => !/dim/.test(el.className || ""));
}

test("shows the sender and message texts in order, announced once", () => {
  const s = setup();
  assert.equal(s.atm.requestCorvinMessage(), true);
  assert.equal(s.toasts(), 1);
  const spans = s.toast().querySelectorAll("span");
  assert.deepEqual(spans.map((el) => el.textContent), [CORVIN_SENDER, CORVIN_MESSAGE]);
  assert.equal(spans[0].className, "toast__sender");
  assert.equal(spans[1].className, "toast__text");
  assert.equal(CORVIN_SENDER, "n_corvin");
  assert.equal(
    CORVIN_MESSAGE,
    "Hi! I think you have my colleague's old laptop. It has company data on it. I can collect it, no questions."
  );
  assert.deepEqual(s.announced, [CORVIN_ANNOUNCEMENT]);
});

test("the Corvin toast has no role=\"status\" anywhere", () => {
  const s = setup();
  s.atm.requestCorvinMessage();
  const els = [s.toast(), ...s.toast().descendants()];
  assert.ok(els.every((el) => el.getAttribute("role") !== "status"));
});

test("the close button removes the toast", () => {
  const s = setup();
  s.atm.requestCorvinMessage();
  s.toast().querySelector("button").dispatch("click");
  assert.equal(s.toasts(), 0);
  assert.equal(s.atm.isToastVisible(), false);
  assert.deepEqual(s.changes, [true, false]);
});

test("closes at 8000 ms and not at 7999 ms", () => {
  const s = setup();
  s.atm.requestCorvinMessage();
  assert.equal(TOAST_TIMEOUT_MS, 8000);
  s.advance(7999);
  assert.equal(s.toasts(), 1);
  s.advance(1);
  assert.equal(s.toasts(), 0);
  assert.equal(s.timers.size, 0);
});

test("the sound plays once per appearance", () => {
  const s = setup();
  s.atm.requestCorvinMessage();
  assert.equal(s.sounds.length, 1);
  s.advance(TOAST_TIMEOUT_MS);
  s.atm.requestCorvinMessage();
  assert.equal(s.sounds.length, 2);
  assert.deepEqual(s.announced, [CORVIN_ANNOUNCEMENT, CORVIN_ANNOUNCEMENT]);
});

test("Calm Mode at request time drops the request after its retry", () => {
  const s = setup();
  s.setCalm(true);
  assert.equal(s.atm.requestCorvinMessage(), false);
  assert.equal(s.timers.size, 1);
  s.advance(RETRY_DELAY_MS);
  assert.equal(s.toasts(), 0);
  assert.equal(s.timers.size, 0);
  assert.deepEqual(s.announced, []);
  assert.equal(s.sounds.length, 0);
});

test("typing gives one retry that shows the toast", () => {
  const s = setup();
  s.gate.noteKeystroke();
  assert.equal(s.atm.requestCorvinMessage(), false);
  assert.equal(s.toasts(), 0);
  s.advance(RETRY_DELAY_MS - 1);
  assert.equal(s.toasts(), 0);
  s.advance(1);
  assert.equal(s.corvinToasts(), 1);
  assert.deepEqual(s.announced, [CORVIN_ANNOUNCEMENT]);
});

test("typing again before the retry drops it, with no timers left", () => {
  const s = setup();
  s.gate.noteKeystroke();
  s.atm.requestCorvinMessage();
  s.advance(RETRY_DELAY_MS - 50);
  s.gate.noteKeystroke();
  s.advance(50);
  assert.equal(s.toasts(), 0);
  assert.equal(s.timers.size, 0);
  s.advance(60_000);
  assert.equal(s.toasts(), 0);
  assert.deepEqual(s.announced, []);
});

test("Calm Mode on removes a visible Corvin toast", () => {
  const s = setup();
  s.atm.requestCorvinMessage();
  s.setCalm(true);
  assert.equal(s.toasts(), 0);
  assert.equal(s.atm.visibleToastKind(), null);
  assert.equal(s.timers.size, 0);
});

test("Calm Mode on cancels a pending Corvin retry", () => {
  const s = setup();
  s.gate.noteKeystroke();
  s.atm.requestCorvinMessage();
  s.setCalm(true);
  s.setCalm(false);
  assert.equal(s.timers.size, 0);
  s.advance(RETRY_DELAY_MS + 10);
  assert.equal(s.toasts(), 0);
  assert.deepEqual(s.announced, []);
});

test("a Corvin request over the Wallpaper toast leaves exactly one toast", () => {
  const s = setup();
  s.atm.requestWallpaperScare();
  assert.equal(s.atm.requestCorvinMessage(), true);
  assert.equal(s.toasts(), 1);
  assert.equal(s.corvinToasts(), 1);
  assert.deepEqual(s.changes, [true, false, true]);
  assert.deepEqual(s.announced, [TOAST_TEXT, CORVIN_ANNOUNCEMENT]);
});

test("no wallpaper dimming while the Corvin toast is visible on its own", () => {
  const s = setup();
  s.atm.requestCorvinMessage();
  assert.equal(s.dimmed(), false);
  assert.ok(hasNoDimming(s));
});

test("no wallpaper dimming right after the Corvin toast replaces the Wallpaper toast", () => {
  const s = setup();
  s.atm.requestWallpaperScare();
  assert.equal(s.dimmed(), true);
  s.atm.requestCorvinMessage();
  assert.equal(s.dimmed(), false);
  assert.ok(hasNoDimming(s));
});

test("visibleToastKind() follows each toast", () => {
  const s = setup();
  assert.equal(s.atm.visibleToastKind(), null);
  s.atm.requestWallpaperScare();
  assert.equal(s.atm.visibleToastKind(), "wallpaper");
  s.atm.requestCorvinMessage();
  assert.equal(s.atm.visibleToastKind(), "corvin");
  assert.equal(s.atm.isToastVisible(), true);
  s.advance(TOAST_TIMEOUT_MS);
  assert.equal(s.atm.visibleToastKind(), null);
  assert.equal(s.atm.isToastVisible(), false);
});

test("destroy() removes the Corvin toast and blocks later requests", () => {
  const s = setup();
  s.atm.requestCorvinMessage();
  s.atm.destroy();
  assert.equal(s.toasts(), 0);
  assert.equal(s.timers.size, 0);
  assert.equal(s.atm.requestCorvinMessage(), false);
  s.advance(RETRY_DELAY_MS + 10);
  assert.equal(s.toasts(), 0);
  assert.equal(s.announced.length, 1);
});

test("the Wallpaper_Scare DOM is unchanged", () => {
  const s = setup();
  s.atm.requestWallpaperScare();
  const toast = s.toast();
  assert.equal(toast.className, "toast");
  assert.equal(toast.getAttribute("role"), "status");
  assert.equal(toast.querySelector("span").textContent, TOAST_TEXT);
  assert.equal(toast.querySelector(".toast--message"), null);
  assert.equal(s.dimmed(), true);
});
