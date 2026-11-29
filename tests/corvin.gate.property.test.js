import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { makeDoc } from "./fakeDom.js";
import {
  createScareGate,
  setScareGate,
  clearScares,
  TYPING_WINDOW_MS,
} from "../src/game/scares.js";
import { installAtmosphere, RETRY_DELAY_MS } from "../src/os/atmosphere.js";

// Feature: hallowin-chapters-2-3, Property 4: The Corvin_Message_Toast obeys the Scare_Gate and retries at most once
// **Validates: Requirements 5.4, 5.5, 5.6, 5.7, 5.11**

beforeEach(() => clearScares());

// Keystroke bursts: short gaps so most keystrokes land inside the Typing_Window.
const burst = fc.record({
  k: fc.constant("burst"),
  gaps: fc.array(fc.integer({ min: 0, max: TYPING_WINDOW_MS - 1 }), { minLength: 1, maxLength: 5 }),
});

// Advances weighted toward the Typing_Window and retry boundaries, up to 12000 ms.
const advanceMs = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 0, max: RETRY_DELAY_MS + 200 }) },
  { weight: 1, arbitrary: fc.integer({ min: 0, max: 12000 }) }
);

const op = fc.oneof(
  { weight: 2, arbitrary: fc.constant({ k: "key" }) },
  { weight: 2, arbitrary: burst },
  { weight: 1, arbitrary: fc.record({ k: fc.constant("calm"), on: fc.boolean() }) },
  { weight: 3, arbitrary: fc.constant({ k: "corvin" }) },
  { weight: 1, arbitrary: fc.constant({ k: "wallpaper" }) },
  { weight: 1, arbitrary: fc.constant({ k: "close" }) },
  { weight: 3, arbitrary: fc.record({ k: fc.constant("advance"), ms: advanceMs }) }
);

// Builds the fake clock, the real gate, and installAtmosphere on a fake DOM.
function setup() {
  clearScares();
  const doc = makeDoc();
  const state = {
    clock: 1_000_000,
    calm: false,
    lastKey: -Infinity,
    corvinRequests: [],
    corvinShows: 0,
    violation: null,
  };
  let nextId = 1;
  const timers = new Map();
  const listeners = new Set();
  const gate = createScareGate({ now: () => state.clock, isCalmMode: () => state.calm });
  setScareGate(gate);

  const toastHost = doc.createElement("div");
  const fail = (msg) => {
    if (state.violation === null) state.violation = msg;
  };
  const isCorvin = (el) => el.classList.contains("toast--message");

  // Check every appearance at the moment it enters the host.
  const realAppend = toastHost.append.bind(toastHost);
  toastHost.append = (...nodes) => {
    realAppend(...nodes);
    if (toastHost.children.length > 1) fail("more than one Atmosphere toast in host");
    for (const n of nodes) {
      if (!isCorvin(n)) continue;
      state.corvinShows++;
      const t = state.clock;
      if (state.calm) fail(`Corvin shown in Calm Mode at ${t}`);
      if (t - state.lastKey < TYPING_WINDOW_MS) fail(`Corvin shown ${t - state.lastKey} ms after a keystroke`);
      const fromRequest = state.corvinRequests.some((r) => t === r || t === r + RETRY_DELAY_MS);
      if (!fromRequest) fail(`Corvin shown at ${t}, not at a request time or its retry`);
    }
  };

  const atm = installAtmosphere({
    dimEl: doc.createElement("div"),
    toastHost,
    doc,
    setTimer: (fn, ms) => {
      const id = nextId++;
      timers.set(id, { fn, at: state.clock + ms });
      return id;
    },
    clearTimer: (id) => timers.delete(id),
    onCalmModeChange: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    playSound: () => {},
  });

  // Runs due timers in time order, setting the clock to each timer's due time.
  const advance = (ms) => {
    const end = state.clock + ms;
    for (;;) {
      const due = [...timers.entries()]
        .filter(([, t]) => t.at <= end)
        .sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!due) break;
      timers.delete(due[0]);
      state.clock = Math.max(state.clock, due[1].at);
      due[1].fn();
    }
    state.clock = end;
  };

  const key = () => {
    gate.noteKeystroke();
    state.lastKey = state.clock;
  };

  const apply = (o) => {
    if (o.k === "key") key();
    else if (o.k === "burst") {
      for (const gap of o.gaps) {
        advance(gap);
        key();
      }
    } else if (o.k === "calm") {
      state.calm = o.on;
      listeners.forEach((fn) => fn(o.on));
    } else if (o.k === "corvin") {
      state.corvinRequests.push(state.clock);
      atm.requestCorvinMessage();
    } else if (o.k === "wallpaper") atm.requestWallpaperScare();
    else if (o.k === "close") {
      const btn = toastHost.querySelector(".toast__close");
      if (btn) btn.dispatch("click");
    } else advance(o.ms);
  };

  return { state, toastHost, apply, isCorvin };
}

test("Property 4: Corvin toast appears only when the gate allows, at a request or its single retry, one toast at a time", () => {
  fc.assert(
    fc.property(fc.array(op, { maxLength: 40 }), (ops) => {
      const { state, toastHost, apply, isCorvin } = setup();
      for (const o of ops) {
        apply(o);
        assert.equal(state.violation, null);
        assert.ok(toastHost.children.length <= 1, "more than one Atmosphere toast in host");
        if (state.calm) {
          assert.ok(!toastHost.children.some(isCorvin), "Corvin toast in host while Calm Mode is on");
        }
        assert.ok(
          state.corvinShows <= state.corvinRequests.length,
          "more Corvin appearances than requests"
        );
      }
    }),
    { numRuns: 250 }
  );
});
