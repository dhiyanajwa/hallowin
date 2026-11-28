import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeDoc } from "./fakeDom.js";
import {
  createScareGate,
  setScareGate,
  clearScares,
  TYPING_WINDOW_MS,
} from "../src/game/scares.js";
import {
  installAtmosphere,
  TOAST_TEXT,
  TOAST_TIMEOUT_MS,
  RETRY_DELAY_MS,
} from "../src/os/atmosphere.js";

// Requirements 13.x: Wallpaper_Scare, gate, retry once, Calm Mode cancel.

beforeEach(() => clearScares());

function setup({ playSound } = {}) {
  const doc = makeDoc();
  const sounds = [];
  const dimEl = doc.createElement("div");
  const toastHost = doc.createElement("div");
  let clock = 10_000_000;
  let nextId = 1;
  const timers = new Map();
  let calm = false;
  const calmListeners = new Set();
  const announced = [];
  const gate = createScareGate({ now: () => clock, isCalmMode: () => calm });
  setScareGate(gate);
  const atm = installAtmosphere({
    dimEl,
    toastHost,
    doc,
    announce: (t) => announced.push(t),
    playSound: playSound || (() => sounds.push(clock)),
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
    atm, gate, dimEl, toastHost, announced, advance, setCalm, timers, sounds,
    toasts: () => toastHost.children.length,
    dimmed: () => dimEl.classList.contains("is-dimmed"),
  };
}

test("shows the dim overlay and the exact toast text when allowed", () => {
  const s = setup();
  assert.equal(s.atm.requestWallpaperScare(), true);
  assert.equal(s.dimmed(), true);
  assert.equal(s.toasts(), 1);
  assert.equal(s.toastHost.children[0].querySelector("span").textContent, "1 new message from n_corvin");
  assert.equal(TOAST_TEXT, "1 new message from n_corvin");
  assert.deepEqual(s.announced, [TOAST_TEXT]);
});

test("toast and dimming clear after the timeout", () => {
  const s = setup();
  s.atm.requestWallpaperScare();
  s.advance(TOAST_TIMEOUT_MS - 1);
  assert.equal(s.toasts(), 1);
  s.advance(1);
  assert.equal(s.toasts(), 0);
  assert.equal(s.dimmed(), false);
});

test("blocked by typing: nothing shown, then retried once after the window", () => {
  const s = setup();
  s.gate.noteKeystroke();
  assert.equal(s.atm.requestWallpaperScare(), false);
  assert.equal(s.toasts(), 0);
  assert.deepEqual(s.announced, []);
  s.advance(RETRY_DELAY_MS - 1);
  assert.equal(s.toasts(), 0);
  s.advance(1);
  assert.equal(s.toasts(), 1);
  assert.deepEqual(s.announced, [TOAST_TEXT]);
  assert.ok(RETRY_DELAY_MS > TYPING_WINDOW_MS);
});

test("dropped if still blocked at the retry, with no second retry", () => {
  const s = setup();
  s.gate.noteKeystroke();
  s.atm.requestWallpaperScare();
  s.advance(RETRY_DELAY_MS - 50);
  s.gate.noteKeystroke(); // typing again just before the retry
  s.advance(50);
  assert.equal(s.toasts(), 0);
  assert.deepEqual(s.announced, []);
  assert.equal(s.timers.size, 0);
  s.advance(60_000);
  assert.equal(s.toasts(), 0);
  assert.deepEqual(s.announced, []);
});

test("blocked by Calm Mode at request: retry is dropped while still calm", () => {
  const s = setup();
  s.setCalm(true);
  assert.equal(s.atm.requestWallpaperScare(), false);
  s.advance(RETRY_DELAY_MS + 10);
  assert.equal(s.toasts(), 0);
  assert.deepEqual(s.announced, []);
});

test("Calm Mode turned on mid-scare clears the overlay and the toast", () => {
  const s = setup();
  s.atm.requestWallpaperScare();
  assert.equal(s.toasts(), 1);
  s.setCalm(true);
  assert.equal(s.dimmed(), false);
  assert.equal(s.toasts(), 0);
  s.advance(TOAST_TIMEOUT_MS * 2);
  assert.equal(s.toasts(), 0);
});

test("Calm Mode turned on cancels a pending retry", () => {
  const s = setup();
  s.gate.noteKeystroke();
  s.atm.requestWallpaperScare();
  s.setCalm(true);
  s.setCalm(false);
  s.advance(RETRY_DELAY_MS + 10);
  assert.equal(s.toasts(), 0);
  assert.deepEqual(s.announced, []);
});

test("closing the toast removes it and the dimming", () => {
  const s = setup();
  s.atm.requestWallpaperScare();
  s.toastHost.children[0].querySelector("button").dispatch("click");
  assert.equal(s.toasts(), 0);
  assert.equal(s.dimmed(), false);
});

test("no replay after destroy, including a pending retry", () => {
  const s = setup();
  s.gate.noteKeystroke();
  s.atm.requestWallpaperScare();
  s.atm.destroy();
  s.advance(RETRY_DELAY_MS + 10);
  assert.equal(s.toasts(), 0);
  assert.equal(s.atm.requestWallpaperScare(), false);
  assert.equal(s.toasts(), 0);
  assert.deepEqual(s.announced, []);
});

test("destroy clears a visible toast and ignores later requests", () => {
  const s = setup();
  s.atm.requestWallpaperScare();
  s.atm.destroy();
  assert.equal(s.toasts(), 0);
  assert.equal(s.dimmed(), false);
  s.atm.requestWallpaperScare();
  assert.equal(s.toasts(), 0);
  assert.equal(s.announced.length, 1);
});

test("notification sound plays only when the toast is shown", () => {
  const s = setup();
  s.gate.noteKeystroke();
  s.atm.requestWallpaperScare(); // blocked: no sound yet
  assert.equal(s.sounds.length, 0);
  s.advance(RETRY_DELAY_MS);
  assert.equal(s.toasts(), 1);
  assert.equal(s.sounds.length, 1);
});

test("no notification sound in Calm Mode", () => {
  const s = setup();
  s.setCalm(true);
  s.atm.requestWallpaperScare();
  s.advance(RETRY_DELAY_MS + 10);
  assert.equal(s.sounds.length, 0);
});

test("a failing notification sound still shows the toast", async () => {
  const throws = setup({ playSound: () => { throw new Error("no audio"); } });
  assert.equal(throws.atm.requestWallpaperScare(), true);
  assert.equal(throws.toasts(), 1);
  clearScares();
  const rejects = setup({ playSound: () => Promise.reject(new Error("blocked")) });
  assert.equal(rejects.atm.requestWallpaperScare(), true);
  assert.equal(rejects.toasts(), 1);
  await new Promise((r) => setImmediate(r)); // no unhandled rejection
});