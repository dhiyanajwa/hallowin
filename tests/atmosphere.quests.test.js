import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeDoc } from "./fakeDom.js";
import { createScareGate, setScareGate, clearScares } from "../src/game/scares.js";
import {
  installAtmosphere,
  TOAST_TEXT,
  TOAST_TIMEOUT_MS,
  RETRY_DELAY_MS,
} from "../src/os/atmosphere.js";

// Requirements 4.8, 5.9, 5.11: onToastChange and isToastVisible on the
// Wallpaper_Scare, with the scare itself unchanged.

beforeEach(() => clearScares());

// Same fake clock, timers and Calm Mode wiring as tests/atmosphere.test.js.
// `onToastChange` is only passed when given, so the default can be tested.
// `log` records listener calls and Toast appends in order.
function setup(opts = {}) {
  const doc = makeDoc();
  const log = [];
  const sounds = [];
  const announced = [];
  const dimEl = doc.createElement("div");
  const toastHost = doc.createElement("div");
  const realAppend = toastHost.append.bind(toastHost);
  toastHost.append = (...nodes) => {
    log.push("append");
    realAppend(...nodes);
  };
  let clock = 10_000_000;
  let nextId = 1;
  const timers = new Map();
  let calm = false;
  const calmListeners = new Set();
  const gate = createScareGate({ now: () => clock, isCalmMode: () => calm });
  setScareGate(gate);
  const options = {
    dimEl,
    toastHost,
    doc,
    announce: (t) => announced.push(t),
    playSound: () => sounds.push(clock),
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
  };
  const s = {
    gate, dimEl, toastHost, log, sounds, announced, timers,
    toasts: () => toastHost.children.length,
    dimmed: () => dimEl.classList.contains("is-dimmed"),
    changes: () => log.filter((e) => e !== "append"),
  };
  if (opts.onToastChange) {
    options.onToastChange = (visible) => opts.onToastChange(visible, s);
  } else if (opts.record) {
    // Record the call plus the state seen at that moment.
    options.onToastChange = (visible) => {
      log.push(visible);
      s.seen.push({ visible, attached: s.toasts(), isVisible: s.atm.isToastVisible() });
    };
  }
  s.seen = [];
  s.atm = installAtmosphere(options);
  s.advance = (ms) => {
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
  };
  s.setCalm = (on) => {
    calm = on;
    calmListeners.forEach((fn) => fn(on));
  };
  s.close = () => toastHost.children[0].querySelector("button").dispatch("click");
  return s;
}

test("onToastChange(true) runs before the Toast is attached", () => {
  const s = setup({ record: true });
  assert.equal(s.atm.requestWallpaperScare(), true);
  assert.deepEqual(s.log, [true, "append"]);
  // Not attached yet during the call, but already reported visible.
  assert.deepEqual(s.seen, [{ visible: true, attached: 0, isVisible: true }]);
  assert.equal(s.toasts(), 1);
  assert.equal(s.atm.isToastVisible(), true);
});

// Each removal path fires onToastChange(false) exactly once, after removal.
const removals = {
  timeout: (s) => s.advance(TOAST_TIMEOUT_MS),
  "close button": (s) => s.close(),
  "Calm_Mode cancel": (s) => s.setCalm(true),
  destroy: (s) => s.atm.destroy(),
};

for (const [name, remove] of Object.entries(removals)) {
  test(`onToastChange(false) once on ${name}, after the Toast is removed`, () => {
    const s = setup({ record: true });
    s.atm.requestWallpaperScare();
    remove(s);
    assert.deepEqual(s.changes(), [true, false]);
    assert.deepEqual(s.seen[1], { visible: false, attached: 0, isVisible: false });
    assert.equal(s.toasts(), 0);
    assert.equal(s.dimmed(), false);
    assert.equal(s.atm.isToastVisible(), false);
    // Later clears do not report the removal again.
    s.advance(TOAST_TIMEOUT_MS * 2);
    s.atm.cancel();
    s.setCalm(true);
    s.atm.destroy();
    assert.deepEqual(s.changes(), [true, false]);
  });
}

test("timeout does not fire onToastChange(false) early", () => {
  const s = setup({ record: true });
  s.atm.requestWallpaperScare();
  s.advance(TOAST_TIMEOUT_MS - 1);
  assert.deepEqual(s.changes(), [true]);
  assert.equal(s.atm.isToastVisible(), true);
  s.advance(1);
  assert.deepEqual(s.changes(), [true, false]);
});

test("onToastChange is never called when no Toast was shown", () => {
  const s = setup({ record: true });
  assert.equal(s.atm.isToastVisible(), false);
  s.gate.noteKeystroke();
  assert.equal(s.atm.requestWallpaperScare(), false); // blocked by typing
  s.atm.cancel(); // cancels the retry, no Toast to remove
  s.setCalm(true);
  assert.equal(s.atm.requestWallpaperScare(), false); // blocked by Calm Mode
  s.advance(RETRY_DELAY_MS + 10);
  s.atm.destroy();
  assert.deepEqual(s.log, []);
  assert.equal(s.atm.isToastVisible(), false);
});

test("isToastVisible follows a Toast shown by the retry", () => {
  const s = setup({ record: true });
  s.gate.noteKeystroke();
  s.atm.requestWallpaperScare();
  assert.equal(s.atm.isToastVisible(), false);
  s.advance(RETRY_DELAY_MS - 1);
  assert.equal(s.atm.isToastVisible(), false);
  s.advance(1);
  assert.equal(s.atm.isToastVisible(), true);
  assert.deepEqual(s.log, [true, "append"]);
  s.advance(TOAST_TIMEOUT_MS);
  assert.equal(s.atm.isToastVisible(), false);
  assert.deepEqual(s.changes(), [true, false]);
});

test("a new Wallpaper_Scare while a Toast is up reports false then true", () => {
  const s = setup({ record: true });
  s.atm.requestWallpaperScare();
  s.advance(1000);
  assert.equal(s.atm.requestWallpaperScare(), true);
  assert.deepEqual(s.log, [true, "append", false, true, "append"]);
  assert.equal(s.toasts(), 1);
  assert.equal(s.atm.isToastVisible(), true);
  // The new Toast has its own full timeout.
  s.advance(TOAST_TIMEOUT_MS - 1);
  assert.equal(s.atm.isToastVisible(), true);
  s.advance(1);
  assert.deepEqual(s.changes(), [true, false, true, false]);
  assert.equal(s.atm.isToastVisible(), false);
});

test("a throwing onToastChange does not break the scare", () => {
  const calls = [];
  const s = setup({
    onToastChange: (visible) => {
      calls.push(visible);
      throw new Error("listener failed");
    },
  });
  assert.equal(s.atm.requestWallpaperScare(), true);
  assert.equal(s.toasts(), 1);
  assert.equal(s.dimmed(), true);
  assert.deepEqual(s.announced, [TOAST_TEXT]);
  assert.equal(s.sounds.length, 1);
  assert.equal(s.atm.isToastVisible(), true);
  s.advance(TOAST_TIMEOUT_MS);
  assert.equal(s.toasts(), 0);
  assert.equal(s.dimmed(), false);
  assert.equal(s.atm.isToastVisible(), false);
  assert.deepEqual(calls, [true, false]);
  // Close and Calm_Mode paths also survive the throw.
  s.atm.requestWallpaperScare();
  s.close();
  assert.equal(s.toasts(), 0);
  s.atm.requestWallpaperScare();
  s.setCalm(true);
  assert.equal(s.toasts(), 0);
  assert.equal(s.dimmed(), false);
  assert.deepEqual(calls, [true, false, true, false, true, false]);
});

// Runs one scripted session and returns what the player would observe.
function observe(s) {
  const trace = [];
  const snap = (label) =>
    trace.push([label, s.toasts(), s.dimmed(), s.announced.length, s.sounds.length, s.timers.size, s.atm.isToastVisible()]);
  snap("start");
  s.atm.requestWallpaperScare();
  snap("shown");
  s.advance(TOAST_TIMEOUT_MS);
  snap("timeout");
  s.gate.noteKeystroke();
  s.atm.requestWallpaperScare();
  snap("blocked");
  s.advance(RETRY_DELAY_MS);
  snap("retried");
  s.close();
  snap("closed");
  s.atm.requestWallpaperScare();
  s.setCalm(true);
  snap("calm");
  s.setCalm(false);
  s.atm.requestWallpaperScare();
  s.atm.destroy();
  snap("destroyed");
  s.atm.requestWallpaperScare();
  s.advance(RETRY_DELAY_MS + TOAST_TIMEOUT_MS);
  snap("after destroy");
  return trace;
}

test("behavior is unchanged without the onToastChange option", () => {
  const without = observe(setup());
  clearScares();
  const withListener = observe(setup({ record: true }));
  assert.deepEqual(without, withListener);
  // Spot-check the default run against the Phase 2 behavior.
  const at = Object.fromEntries(without.map(([label, ...rest]) => [label, rest]));
  assert.deepEqual(at.shown, [1, true, 1, 1, 1, true]);
  assert.deepEqual(at.timeout, [0, false, 1, 1, 0, false]);
  assert.deepEqual(at.blocked, [0, false, 1, 1, 1, false]);
  assert.deepEqual(at.retried, [1, true, 2, 2, 1, true]);
  assert.deepEqual(at["after destroy"], [0, false, 4, 4, 0, false]);
});
