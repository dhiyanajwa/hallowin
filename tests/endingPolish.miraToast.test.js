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
  CORVIN_SENDER,
  CORVIN_MESSAGE,
  CORVIN_ANNOUNCEMENT,
  SIGN_IN_TEXT,
  MIRA_SENDER,
  MIRA_TOAST_MESSAGE,
  MIRA_TOAST_ANNOUNCEMENT,
} from "../src/os/atmosphere.js";

// Requirements 2.2-2.5, 2.7-2.12, 13.4, 15.6: the Mira_Toast in the Atmosphere.

beforeEach(() => clearScares());

// Fake DOM, real Scare_Gate, fake clock with injected timers and playSound.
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

// Plain snapshot of a fake element tree: tag, class, attributes, type, text, children.
function snapshot(el) {
  return {
    tag: el.tagName,
    className: el.className,
    attributes: { ...el.attributes },
    type: el.type,
    text: el.textContent,
    children: el.children.map(snapshot),
  };
}

// The message toast DOM for a sender and message, as built before this feature.
function expectedMessageToast(sender, message) {
  return {
    tag: "DIV",
    className: "toast toast--message",
    attributes: { role: "group", "aria-label": `Message from ${sender}` },
    type: undefined,
    text: "",
    children: [
      {
        tag: "DIV",
        className: "toast__body",
        attributes: {},
        type: undefined,
        text: "",
        children: [
          { tag: "SPAN", className: "toast__sender", attributes: {}, type: undefined, text: sender, children: [] },
          { tag: "SPAN", className: "toast__text", attributes: {}, type: undefined, text: message, children: [] },
        ],
      },
      {
        tag: "BUTTON",
        className: "toast__close",
        attributes: { "aria-label": "Close notification" },
        type: "button",
        text: "Close",
        children: [],
      },
    ],
  };
}

// True when no dim class exists on the overlay, the host, or any toast element.
function hasNoDimming(s) {
  const all = [s.dimEl, s.toastHost, ...s.toastHost.descendants()];
  return all.every((el) => !/dim/.test(el.className || ""));
}

test("the Mira_Toast texts and announcement are exact", () => {
  assert.equal(MIRA_SENDER, "mira_hale");
  assert.equal(MIRA_TOAST_MESSAGE, "See you on the team page.");
  assert.equal(MIRA_TOAST_ANNOUNCEMENT, "mira_hale: See you on the team page.");
});

test("shows the message toast DOM with sender, message, role and name, announced once", () => {
  const s = setup();
  assert.equal(s.atm.showMiraToast(), true);
  assert.equal(s.toasts(), 1);
  const toast = s.toast();
  assert.deepEqual(snapshot(toast), expectedMessageToast(MIRA_SENDER, MIRA_TOAST_MESSAGE));
  assert.equal(toast.className, "toast toast--message");
  assert.equal(toast.getAttribute("role"), "group");
  assert.equal(toast.getAttribute("aria-label"), "Message from mira_hale");
  assert.equal(toast.querySelector(".toast__sender").textContent, "mira_hale");
  assert.equal(toast.querySelector(".toast__text").textContent, "See you on the team page.");
  assert.ok([toast, ...toast.descendants()].every((el) => el.getAttribute("role") !== "status"));
  assert.deepEqual(s.announced, [MIRA_TOAST_ANNOUNCEMENT]);
  assert.equal(s.atm.visibleToastKind(), "mira");
  assert.equal(s.atm.isToastVisible(), true);
  assert.deepEqual(s.changes, [true]);
});

test("plays one sound when silent is false or missing", () => {
  const s = setup();
  s.atm.showMiraToast({ silent: false });
  assert.equal(s.sounds.length, 1);
  s.advance(TOAST_TIMEOUT_MS);
  s.atm.showMiraToast();
  assert.equal(s.sounds.length, 2);
  assert.deepEqual(s.announced, [MIRA_TOAST_ANNOUNCEMENT, MIRA_TOAST_ANNOUNCEMENT]);
});

test("plays no sound when silent is true, and still shows and announces", () => {
  const s = setup();
  assert.equal(s.atm.showMiraToast({ silent: true }), true);
  assert.equal(s.sounds.length, 0);
  assert.equal(s.toasts(), 1);
  assert.deepEqual(s.announced, [MIRA_TOAST_ANNOUNCEMENT]);
});

test("shows under Calm_Mode", () => {
  const s = setup();
  s.setCalm(true);
  assert.equal(s.atm.showMiraToast({ silent: true }), true);
  assert.equal(s.atm.visibleToastKind(), "mira");
  assert.deepEqual(s.announced, [MIRA_TOAST_ANNOUNCEMENT]);
});

test("shows right away while the Scare_Gate blocks for typing", () => {
  const s = setup();
  s.gate.noteKeystroke();
  assert.equal(s.gate.canFire(), false);
  assert.equal(s.atm.showMiraToast(), true);
  assert.equal(s.toasts(), 1);
  assert.equal(s.sounds.length, 1);
  assert.deepEqual(s.announced, [MIRA_TOAST_ANNOUNCEMENT]);
  // Only the 8 second close is pending, no gate retry.
  assert.equal(s.timers.size, 1);
});

test("closes at 8000 ms and not at 7999 ms", () => {
  const s = setup();
  s.atm.showMiraToast();
  s.advance(TOAST_TIMEOUT_MS - 1);
  assert.equal(s.toasts(), 1);
  s.advance(1);
  assert.equal(s.toasts(), 0);
  assert.equal(s.atm.visibleToastKind(), null);
  assert.equal(s.timers.size, 0);
  assert.deepEqual(s.changes, [true, false]);
});

test("the close button removes the toast and its timer", () => {
  const s = setup();
  s.atm.showMiraToast();
  s.toast().querySelector("button.toast__close").dispatch("click");
  assert.equal(s.toasts(), 0);
  assert.equal(s.atm.isToastVisible(), false);
  assert.equal(s.timers.size, 0);
  assert.deepEqual(s.changes, [true, false]);
});

test("no wallpaper dimming, also after replacing the Wallpaper toast", () => {
  const s = setup();
  s.atm.showMiraToast();
  assert.equal(s.dimmed(), false);
  assert.ok(hasNoDimming(s));
  s.atm.requestWallpaperScare();
  assert.equal(s.dimmed(), true);
  s.atm.showMiraToast();
  assert.equal(s.dimmed(), false);
  assert.ok(hasNoDimming(s));
});

test("replaces each visible Atmosphere_Toast, leaving exactly one toast", () => {
  const cases = [
    ["wallpaper", (s) => s.atm.requestWallpaperScare(), TOAST_TEXT],
    ["corvin", (s) => s.atm.requestCorvinMessage(), CORVIN_ANNOUNCEMENT],
    ["signIn", (s) => s.atm.showSignIn(), SIGN_IN_TEXT],
    ["mira", (s) => s.atm.showMiraToast(), MIRA_TOAST_ANNOUNCEMENT],
  ];
  for (const [kind, show, first] of cases) {
    clearScares();
    const s = setup();
    show(s);
    assert.equal(s.atm.visibleToastKind(), kind);
    assert.equal(s.atm.showMiraToast(), true);
    assert.equal(s.toasts(), 1, kind);
    assert.equal(s.atm.visibleToastKind(), "mira");
    assert.deepEqual(snapshot(s.toast()), expectedMessageToast(MIRA_SENDER, MIRA_TOAST_MESSAGE));
    assert.deepEqual(s.changes, [true, false, true], kind);
    assert.deepEqual(s.announced, [first, MIRA_TOAST_ANNOUNCEMENT], kind);
    // The old close timer is gone; only the new one is pending.
    assert.equal(s.timers.size, 1, kind);
    s.advance(TOAST_TIMEOUT_MS);
    assert.equal(s.toasts(), 0, kind);
  }
});

test("turning Calm_Mode on removes a visible Mira_Toast and its timer", () => {
  const s = setup();
  s.atm.showMiraToast();
  s.setCalm(true);
  assert.equal(s.toasts(), 0);
  assert.equal(s.atm.visibleToastKind(), null);
  assert.equal(s.timers.size, 0);
  assert.deepEqual(s.changes, [true, false]);
});

test("destroy removes the Mira_Toast, cancels its timer, and later calls return false", () => {
  const s = setup();
  s.atm.showMiraToast();
  s.atm.destroy();
  assert.equal(s.toasts(), 0);
  assert.equal(s.timers.size, 0);
  assert.equal(s.atm.showMiraToast(), false);
  assert.equal(s.atm.showMiraToast({ silent: true }), false);
  assert.equal(s.toasts(), 0);
  assert.equal(s.announced.length, 1);
  assert.equal(s.sounds.length, 1);
});

test("returns false without a toast host", () => {
  const doc = makeDoc();
  const announced = [];
  const atm = installAtmosphere({
    dimEl: doc.createElement("div"),
    toastHost: null,
    doc,
    announce: (t) => announced.push(t),
    playSound: () => {},
    setTimer: () => 1,
    clearTimer: () => {},
    onCalmModeChange: () => () => {},
  });
  assert.equal(atm.showMiraToast(), false);
  assert.deepEqual(announced, []);
  atm.destroy();
});

test("buildCorvinToast() with no argument gives the same DOM as before", () => {
  const s = setup();
  assert.equal(s.atm.requestCorvinMessage(), true);
  assert.deepEqual(snapshot(s.toast()), expectedMessageToast(CORVIN_SENDER, CORVIN_MESSAGE));
  assert.equal(s.atm.visibleToastKind(), "corvin");
  assert.deepEqual(s.announced, [CORVIN_ANNOUNCEMENT]);
});
