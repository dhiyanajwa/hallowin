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
  CORVIN_SECOND_SCARE_NAME,
  CORVIN_SECOND_MESSAGE,
  CORVIN_SECOND_ANNOUNCEMENT,
  SIGN_IN_TEXT,
} from "../src/os/atmosphere.js";

// Requirements 7.2-7.11, 7.13, 7.14, 14.1, 14.2, 14.10, 20.2:
// Corvin_Second_Toast and Sign_In_Toast in the Atmosphere.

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
    dimmed: () => dimEl.classList.contains("is-dimmed"),
  };
}

// True when no dim class or dim element exists anywhere in the host or overlay.
function hasNoDimming(s) {
  const all = [s.dimEl, s.toastHost, ...s.toastHost.descendants()];
  return all.every((el) => !/dim/.test(el.className || ""));
}

// Span texts of the visible toast, in order.
function spanTexts(s) {
  return s.toast().querySelectorAll("span").map((el) => el.textContent);
}

// ---------- Corvin_Second_Toast ----------

test("Corvin second: exact texts and constants", () => {
  assert.equal(CORVIN_SECOND_SCARE_NAME, "corvinSecond");
  assert.equal(CORVIN_SECOND_MESSAGE, "You're looking for someone who doesn't exist. Turn it off.");
  assert.equal(
    CORVIN_SECOND_ANNOUNCEMENT,
    "n_corvin: You're looking for someone who doesn't exist. Turn it off."
  );
});

test("Corvin second: shows the sender and message in order, announced once", () => {
  const s = setup();
  assert.equal(s.atm.requestCorvinSecond(), true);
  assert.equal(s.toasts(), 1);
  const toast = s.toast();
  assert.equal(toast.className, "toast toast--message");
  assert.equal(toast.getAttribute("role"), "group");
  const spans = toast.querySelectorAll("span");
  assert.deepEqual(spans.map((el) => el.textContent), [CORVIN_SENDER, CORVIN_SECOND_MESSAGE]);
  assert.equal(spans[0].className, "toast__sender");
  assert.equal(spans[1].className, "toast__text");
  assert.deepEqual(s.announced, [CORVIN_SECOND_ANNOUNCEMENT]);
});

test("Corvin second: the close button removes it", () => {
  const s = setup();
  s.atm.requestCorvinSecond();
  const close = s.toast().querySelector("button");
  assert.equal(close.className, "toast__close");
  close.dispatch("click");
  assert.equal(s.toasts(), 0);
  assert.equal(s.atm.visibleToastKind(), null);
  assert.deepEqual(s.changes, [true, false]);
  assert.equal(s.timers.size, 0);
});

test("Corvin second: closes at 8000 ms and not at 7999 ms", () => {
  const s = setup();
  s.atm.requestCorvinSecond();
  s.advance(7999);
  assert.equal(s.toasts(), 1);
  s.advance(1);
  assert.equal(s.toasts(), 0);
  assert.equal(s.timers.size, 0);
});

test("Corvin second: no wallpaper dim class or element", () => {
  const s = setup();
  s.atm.requestCorvinSecond();
  assert.equal(s.dimmed(), false);
  assert.ok(hasNoDimming(s));
});

test("Corvin second: one sound per appearance", () => {
  const s = setup();
  s.atm.requestCorvinSecond();
  assert.equal(s.sounds.length, 1);
  s.advance(TOAST_TIMEOUT_MS);
  s.atm.requestCorvinSecond();
  assert.equal(s.sounds.length, 2);
  assert.deepEqual(s.announced, [CORVIN_SECOND_ANNOUNCEMENT, CORVIN_SECOND_ANNOUNCEMENT]);
});

test("Corvin second: blocked under Calm Mode, retry dropped, no timers left", () => {
  const s = setup();
  s.setCalm(true);
  assert.equal(s.atm.requestCorvinSecond(), false);
  s.advance(RETRY_DELAY_MS);
  assert.equal(s.toasts(), 0);
  assert.equal(s.timers.size, 0);
  assert.deepEqual(s.announced, []);
  assert.equal(s.sounds.length, 0);
});

test("Corvin second: blocked while typing, then shown once by the retry", () => {
  const s = setup();
  s.gate.noteKeystroke();
  assert.equal(s.atm.requestCorvinSecond(), false);
  assert.equal(s.toasts(), 0);
  s.advance(RETRY_DELAY_MS - 1);
  assert.equal(s.toasts(), 0);
  s.advance(1);
  assert.equal(s.atm.visibleToastKind(), "corvinSecond");
  assert.deepEqual(s.announced, [CORVIN_SECOND_ANNOUNCEMENT]);
  s.advance(TOAST_TIMEOUT_MS);
  assert.equal(s.timers.size, 0);
  s.advance(60_000);
  assert.deepEqual(s.announced, [CORVIN_SECOND_ANNOUNCEMENT]);
});

test("Corvin second: dropped if still typing at the retry, with no timers left", () => {
  const s = setup();
  s.gate.noteKeystroke();
  s.atm.requestCorvinSecond();
  s.advance(RETRY_DELAY_MS - 50);
  s.gate.noteKeystroke();
  s.advance(50);
  assert.equal(s.toasts(), 0);
  assert.equal(s.timers.size, 0);
  s.advance(60_000);
  assert.equal(s.toasts(), 0);
  assert.deepEqual(s.announced, []);
});

test("Corvin second: Calm Mode on removes a visible toast", () => {
  const s = setup();
  s.atm.requestCorvinSecond();
  s.setCalm(true);
  assert.equal(s.toasts(), 0);
  assert.equal(s.atm.visibleToastKind(), null);
  assert.equal(s.timers.size, 0);
});

test("Corvin second: Calm Mode on cancels a pending retry", () => {
  const s = setup();
  s.gate.noteKeystroke();
  s.atm.requestCorvinSecond();
  assert.equal(s.timers.size, 1);
  s.setCalm(true);
  s.setCalm(false);
  assert.equal(s.timers.size, 0);
  s.advance(RETRY_DELAY_MS + 10);
  assert.equal(s.toasts(), 0);
  assert.deepEqual(s.announced, []);
});

test("Corvin second replaces the Wallpaper toast and is replaced by it, one toast each time", () => {
  const s = setup();
  s.atm.requestWallpaperScare();
  assert.equal(s.dimmed(), true);
  s.atm.requestCorvinSecond();
  assert.equal(s.toasts(), 1);
  assert.equal(s.atm.visibleToastKind(), "corvinSecond");
  assert.equal(s.dimmed(), false);
  assert.ok(hasNoDimming(s));
  s.atm.requestWallpaperScare();
  assert.equal(s.toasts(), 1);
  assert.equal(s.atm.visibleToastKind(), "wallpaper");
  assert.equal(s.toast().querySelector("span").textContent, TOAST_TEXT);
  assert.deepEqual(s.announced, [TOAST_TEXT, CORVIN_SECOND_ANNOUNCEMENT, TOAST_TEXT]);
});

test("Corvin second replaces the Corvin message toast and is replaced by it, one toast each time", () => {
  const s = setup();
  s.atm.requestCorvinMessage();
  s.atm.requestCorvinSecond();
  assert.equal(s.toasts(), 1);
  assert.deepEqual(spanTexts(s), [CORVIN_SENDER, CORVIN_SECOND_MESSAGE]);
  s.atm.requestCorvinMessage();
  assert.equal(s.toasts(), 1);
  assert.equal(s.atm.visibleToastKind(), "corvin");
  assert.deepEqual(spanTexts(s), [CORVIN_SENDER, CORVIN_MESSAGE]);
  assert.deepEqual(s.changes, [true, false, true, false, true]);
});

test("Corvin second: visibleToastKind() is 'corvinSecond'", () => {
  const s = setup();
  s.atm.requestCorvinSecond();
  assert.equal(s.atm.visibleToastKind(), "corvinSecond");
  assert.equal(s.atm.isToastVisible(), true);
});

test("Corvin second: destroy() removes it and blocks later requests", () => {
  const s = setup();
  s.atm.requestCorvinSecond();
  s.atm.destroy();
  assert.equal(s.toasts(), 0);
  assert.equal(s.timers.size, 0);
  assert.equal(s.atm.requestCorvinSecond(), false);
  s.advance(RETRY_DELAY_MS + 10);
  assert.equal(s.toasts(), 0);
  assert.equal(s.announced.length, 1);
});

test("destroy() also cancels a pending Corvin second retry", () => {
  const s = setup();
  s.gate.noteKeystroke();
  s.atm.requestCorvinSecond();
  s.atm.destroy();
  assert.equal(s.timers.size, 0);
  s.advance(RETRY_DELAY_MS + 10);
  assert.equal(s.toasts(), 0);
  assert.deepEqual(s.announced, []);
});

test("the Corvin message toast keeps the Chapters 2-3 DOM (buildCorvinToast() default)", () => {
  const s = setup();
  s.atm.requestCorvinMessage();
  const toast = s.toast();
  assert.equal(toast.className, "toast toast--message");
  assert.equal(toast.getAttribute("role"), "group");
  assert.equal(toast.getAttribute("aria-label"), `Message from ${CORVIN_SENDER}`);
  assert.deepEqual(toast.children.map((c) => c.className), ["toast__body", "toast__close"]);
  const body = toast.children[0];
  assert.deepEqual(body.children.map((c) => [c.className, c.textContent]), [
    ["toast__sender", CORVIN_SENDER],
    ["toast__text", CORVIN_MESSAGE],
  ]);
  assert.deepEqual(s.announced, [CORVIN_ANNOUNCEMENT]);
});

// ---------- Sign_In_Toast ----------

test("Sign-in: exact text, DOM, one announcement, and sound", () => {
  const s = setup();
  assert.equal(SIGN_IN_TEXT, "New sign-in from an unknown device");
  assert.equal(s.atm.showSignIn(), true);
  assert.equal(s.toasts(), 1);
  const toast = s.toast();
  assert.equal(toast.className, "toast toast--signin");
  assert.equal(toast.getAttribute("role"), "group");
  assert.equal(toast.getAttribute("aria-label"), "Sign-in notice");
  assert.deepEqual(spanTexts(s), [SIGN_IN_TEXT]);
  assert.ok(toast.querySelector("button.toast__close"));
  assert.deepEqual(s.announced, [SIGN_IN_TEXT]);
  assert.equal(s.sounds.length, 1);
  assert.deepEqual(s.changes, [true]);
});

test("Sign-in: silent: true plays no sound but still announces once", () => {
  const s = setup();
  s.atm.showSignIn({ silent: true });
  assert.equal(s.toasts(), 1);
  assert.equal(s.sounds.length, 0);
  assert.deepEqual(s.announced, [SIGN_IN_TEXT]);
});

test("Sign-in: shown while the gate blocks scares (typing)", () => {
  const s = setup();
  s.gate.noteKeystroke();
  assert.equal(s.gate.canFire(), false);
  assert.equal(s.atm.requestCorvinSecond(), false);
  assert.equal(s.atm.showSignIn(), true);
  assert.equal(s.atm.visibleToastKind(), "signIn");
  assert.deepEqual(s.announced, [SIGN_IN_TEXT]);
  assert.equal(s.sounds.length, 1);
});

test("Sign-in: shown while Calm Mode is on, silent when asked", () => {
  const s = setup();
  s.setCalm(true);
  assert.equal(s.atm.showSignIn({ silent: true }), true);
  assert.equal(s.toasts(), 1);
  assert.equal(s.atm.visibleToastKind(), "signIn");
  assert.equal(s.sounds.length, 0);
  assert.deepEqual(s.announced, [SIGN_IN_TEXT]);
});

test("Sign-in replaces a visible toast, leaving one toast and no dimming", () => {
  const s = setup();
  s.atm.requestWallpaperScare();
  s.atm.showSignIn();
  assert.equal(s.toasts(), 1);
  assert.equal(s.dimmed(), false);
  assert.equal(s.atm.visibleToastKind(), "signIn");
  s.atm.requestCorvinSecond();
  s.atm.showSignIn();
  assert.equal(s.toasts(), 1);
  assert.deepEqual(spanTexts(s), [SIGN_IN_TEXT]);
});

test("Sign-in closes at 8000 ms and by its close button", () => {
  const s = setup();
  s.atm.showSignIn();
  s.advance(7999);
  assert.equal(s.toasts(), 1);
  s.advance(1);
  assert.equal(s.toasts(), 0);
  assert.equal(s.timers.size, 0);
  s.atm.showSignIn();
  s.toast().querySelector("button").dispatch("click");
  assert.equal(s.toasts(), 0);
  assert.equal(s.atm.visibleToastKind(), null);
});

test("Sign-in: destroy() removes it and later calls return false", () => {
  const s = setup();
  s.atm.showSignIn();
  s.atm.destroy();
  assert.equal(s.toasts(), 0);
  assert.equal(s.timers.size, 0);
  assert.equal(s.atm.visibleToastKind(), null);
  assert.equal(s.atm.showSignIn(), false);
  assert.equal(s.toasts(), 0);
  assert.equal(s.announced.length, 1);
});
