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

// Feature: hallowin-phase2-desktop, Property 30: Wallpaper_Scare obeys the gate
// **Validates: Requirements 13.3, 13.4, 13.8**

beforeEach(() => clearScares());

const op = fc.oneof(
  fc.constant({ k: "key" }),
  fc.constant({ k: "request" }),
  fc.record({ k: fc.constant("advance"), ms: fc.integer({ min: 0, max: 8000 }) }),
  fc.record({ k: fc.constant("calm"), on: fc.boolean() })
);

test("Property 30: effect never runs in Calm Mode or within 3000 ms of a keystroke, and at most once per request", () => {
  fc.assert(
    fc.property(fc.array(op, { maxLength: 40 }), (ops) => {
      clearScares();
      const doc = makeDoc();
      let clock = 1_000_000;
      let nextId = 1;
      const timers = new Map();
      let calm = false;
      let lastKey = -Infinity;
      const listeners = new Set();
      const gate = createScareGate({ now: () => clock, isCalmMode: () => calm });
      setScareGate(gate);
      let shows = 0;
      let requests = 0;
      let violation = null;
      const atm = installAtmosphere({
        dimEl: doc.createElement("div"),
        toastHost: doc.createElement("div"),
        doc,
        announce: () => {
          shows++;
          if (calm) violation = "shown in Calm Mode";
          if (clock - lastKey < TYPING_WINDOW_MS) violation = "shown within typing window";
        },
        setTimer: (fn, ms) => {
          const id = nextId++;
          timers.set(id, { fn, at: clock + ms });
          return id;
        },
        clearTimer: (id) => timers.delete(id),
        onCalmModeChange: (fn) => {
          listeners.add(fn);
          return () => listeners.delete(fn);
        },
      });
      const advance = (ms) => {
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
      for (const o of ops) {
        if (o.k === "key") {
          gate.noteKeystroke();
          lastKey = clock;
        } else if (o.k === "request") {
          requests++;
          atm.requestWallpaperScare();
        } else if (o.k === "advance") advance(o.ms);
        else {
          calm = o.on;
          listeners.forEach((fn) => fn(o.on));
        }
        assert.equal(violation, null);
        assert.ok(shows <= requests, "more shows than requests");
      }
    }),
    { numRuns: 200 }
  );
});

test("Property 30: a blocked request retries only after the window has passed, and only once", () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: TYPING_WINDOW_MS - 1 }), fc.boolean(), (since, typeAgain) => {
      clearScares();
      const doc = makeDoc();
      let clock = 1_000_000;
      let pending = null;
      let timerCount = 0;
      const gate = createScareGate({ now: () => clock, isCalmMode: () => false });
      setScareGate(gate);
      let shows = 0;
      const atm = installAtmosphere({
        dimEl: doc.createElement("div"),
        toastHost: doc.createElement("div"),
        doc,
        announce: () => shows++,
        setTimer: (fn, ms) => {
          timerCount++;
          if (ms === RETRY_DELAY_MS) pending = { fn, at: clock + ms };
          return timerCount;
        },
        clearTimer: () => {},
        onCalmModeChange: () => () => {},
      });
      gate.noteKeystroke();
      clock += since;
      assert.equal(atm.requestWallpaperScare(), false);
      assert.equal(shows, 0);
      assert.ok(pending, "retry scheduled");
      assert.ok(pending.at - clock >= TYPING_WINDOW_MS - since + 100 - 100 + 0);
      clock = pending.at;
      if (typeAgain) gate.noteKeystroke();
      const before = timerCount;
      pending.fn();
      assert.equal(shows, typeAgain ? 0 : 1);
      // No second retry is scheduled (the only new timer may be the toast hide timer).
      assert.ok(timerCount - before <= (typeAgain ? 0 : 1));
    }),
    { numRuns: 100 }
  );
});
