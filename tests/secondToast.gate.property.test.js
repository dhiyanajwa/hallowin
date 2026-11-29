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
import {
  installAtmosphere,
  RETRY_DELAY_MS,
  CORVIN_SECOND_MESSAGE,
} from "../src/os/atmosphere.js";

// Feature: hallowin-chapters-4-6-ending, Property 5: The Corvin_Second_Toast obeys the Scare_Gate
// **Validates: Requirements 7.2, 7.4, 7.5, 7.6, 7.7, 7.11**

beforeEach(() => clearScares());

// Keystroke bursts: short gaps so most keystrokes land inside the Typing_Window.
const burst = fc.record({
  k: fc.constant("burst"),
  gaps: fc.array(fc.integer({ min: 0, max: TYPING_WINDOW_MS - 1 }), { minLength: 1, maxLength: 5 }),
});

// Advances weighted toward the Typing_Window and retry boundaries, up to 12000 ms.
const advanceMs = fc.oneof(
  { weight: 2, arbitrary: fc.constant(RETRY_DELAY_MS) },
  { weight: 3, arbitrary: fc.integer({ min: 0, max: RETRY_DELAY_MS + 200 }) },
  { weight: 1, arbitrary: fc.integer({ min: 0, max: 12000 }) }
);

const op = fc.oneof(
  { weight: 2, arbitrary: fc.constant({ k: "key" }) },
  { weight: 2, arbitrary: burst },
  { weight: 1, arbitrary: fc.record({ k: fc.constant("calm"), on: fc.boolean() }) },
  { weight: 3, arbitrary: fc.constant({ k: "second" }) },
  { weight: 1, arbitrary: fc.constant({ k: "wallpaper" }) },
  { weight: 1, arbitrary: fc.constant({ k: "corvin" }) },
  { weight: 1, arbitrary: fc.constant({ k: "close" }) },
  { weight: 3, arbitrary: fc.record({ k: fc.constant("advance"), ms: advanceMs }) }
);

// True when the element is a Corvin_Second_Toast (same styling as the first, other text).
const isSecond = (el) =>
  el.classList.contains("toast--message") &&
  el.querySelectorAll("span").some((s) => s.textContent === CORVIN_SECOND_MESSAGE);

// Coverage counters across all runs: appearances right at the call and via the retry.
const coverage = { direct: 0, retry: 0 };

// Builds the fake clock, the real gate, and installAtmosphere on a fake DOM.
function setup() {
  clearScares();
  const doc = makeDoc();
  const state = {
    clock: 1_000_000,
    calm: false,
    requests: [], // { at, used } per requestCorvinSecond call
    activeCall: null, // request being handled synchronously, if any
    shows: 0,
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

  // Match an appearance to the call that caused it; each call is used at most once.
  function claimRequest(t) {
    if (state.activeCall) {
      const r = state.activeCall;
      if (r.used) return fail("one requestCorvinSecond call appeared twice");
      if (t !== r.at) return fail(`direct appearance at ${t}, call at ${r.at}`);
      r.used = true;
      coverage.direct++;
      return;
    }
    const r =
      state.requests.find((q) => !q.used && t === q.at + RETRY_DELAY_MS) ||
      state.requests.find((q) => !q.used && t === q.at);
    if (!r) return fail(`Corvin second shown at ${t}, not at an unused call time or its retry`);
    r.used = true;
    if (t === r.at + RETRY_DELAY_MS) coverage.retry++;
    else coverage.direct++;
  }

  // Check every appearance at the moment it enters the host.
  const realAppend = toastHost.append.bind(toastHost);
  toastHost.append = (...nodes) => {
    realAppend(...nodes);
    if (toastHost.children.length > 1) fail("more than one Atmosphere toast in host");
    for (const n of nodes) {
      if (!isSecond(n)) continue;
      state.shows++;
      const t = state.clock;
      if (state.calm) fail(`Corvin second shown in Calm Mode at ${t}`);
      if (gate.isTyping()) fail(`Corvin second shown while typing at ${t}`);
      claimRequest(t);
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

  const apply = (o) => {
    if (o.k === "key") gate.noteKeystroke();
    else if (o.k === "burst") {
      for (const gap of o.gaps) {
        advance(gap);
        gate.noteKeystroke();
      }
    } else if (o.k === "calm") {
      state.calm = o.on;
      listeners.forEach((fn) => fn(o.on));
    } else if (o.k === "second") {
      const r = { at: state.clock, used: false };
      state.requests.push(r);
      state.activeCall = r;
      try {
        atm.requestCorvinSecond();
      } finally {
        state.activeCall = null;
      }
    } else if (o.k === "wallpaper") atm.requestWallpaperScare();
    else if (o.k === "corvin") atm.requestCorvinMessage();
    else if (o.k === "close") {
      const btn = toastHost.querySelector(".toast__close");
      if (btn) btn.dispatch("click");
    } else advance(o.ms);
  };

  return { state, toastHost, apply };
}

test("Property 5: Corvin second toast appears only when the gate allows, at a call or its single retry, one toast at a time", () => {
  coverage.direct = 0;
  coverage.retry = 0;
  fc.assert(
    fc.property(fc.array(op, { maxLength: 40 }), (ops) => {
      const { state, toastHost, apply } = setup();
      for (const o of ops) {
        apply(o);
        assert.equal(state.violation, null);
        assert.ok(toastHost.children.length <= 1, "more than one Atmosphere toast in host");
        if (state.calm) {
          assert.ok(!toastHost.children.some(isSecond), "Corvin second toast in host while Calm Mode is on");
        }
        assert.ok(state.shows <= state.requests.length, "more appearances than requestCorvinSecond calls");
      }
    }),
    { numRuns: 250 }
  );
  // The generators must reach both paths: shown at the call and shown by the retry.
  assert.ok(coverage.direct > 0, "no run showed the toast directly at a call");
  assert.ok(coverage.retry > 0, "no run showed the toast through the retry");
});
