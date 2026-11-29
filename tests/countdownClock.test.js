// Countdown controller and Countdown_Display in the Taskbar tray.
// Fake DOM, fake clock, and injected interval timers; the real Taskbar and
// the real Calm_Mode store from controls.js.
// Requirements 8.4 to 8.10, 8.12 to 8.16, 20.2.
//
// Layout: shared helpers first, then the Taskbar and controller checks
// (task 8.7). Desktop-level checks (task 12.6) are appended at the end.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createTaskbar } from "../src/os/taskbar.js";
import { createCountdownClock } from "../src/os/countdownClock.js";
import { applyCalmMode, isCalmMode, onCalmModeChange } from "../src/os/controls.js";
import { COUNTDOWN_MS, formatCountdown } from "../src/game/countdown.js";
import { makeDoc } from "./fakeDom.js";

// ---- Shared helpers ---------------------------------------------------------

const START_TEXT = "A countdown started: 10:00.";
const END_TEXT = "The countdown stopped at 00:00.";

const savedDocument = globalThis.document;
const savedMatchMedia = globalThis.matchMedia;
afterEach(() => {
  applyCalmMode(false);
  globalThis.document = savedDocument;
  if (savedMatchMedia === undefined) delete globalThis.matchMedia;
  else globalThis.matchMedia = savedMatchMedia;
});

// Fake clock with interval timers. advance(ms) fires due intervals in time order.
function makeClock(start = 1_000_000) {
  let t = start;
  let nextId = 1;
  const intervals = new Map(); // id -> { fn, ms, due }
  const periods = [];
  return {
    now: () => t,
    setTimer(fn, ms) {
      const id = nextId++;
      periods.push(ms);
      intervals.set(id, { fn, ms, due: t + ms });
      return id;
    },
    clearTimer(id) {
      intervals.delete(id);
    },
    advance(ms) {
      const end = t + ms;
      for (;;) {
        let entry = null;
        for (const v of intervals.values()) {
          if (v.due <= end && (!entry || v.due < entry.due)) entry = v;
        }
        if (!entry) break;
        t = entry.due;
        entry.due += entry.ms;
        entry.fn(); // may clear its own interval; the next loop skips it
      }
      t = end;
    },
    activeCount: () => intervals.size,
    periods,
  };
}

// Fake visibility source: fire(hidden) calls the subscribed handler.
function makeVisibility() {
  let handler = null;
  let unsubscribed = 0;
  return {
    subscribe(fn) {
      handler = fn;
      return () => {
        handler = null;
        unsubscribed++;
      };
    },
    fire(hidden) {
      if (handler) handler(hidden);
    },
    isSubscribed: () => handler !== null,
    unsubscribed: () => unsubscribed,
  };
}

// Real Taskbar on a fake DOM, as in tests/taskbar.test.js.
function mountTaskbar() {
  const doc = makeDoc();
  globalThis.document = doc; // applyCalmMode touches document.documentElement
  const tb = createTaskbar({ doc, now: () => new Date(2024, 0, 1, 9, 5) });
  doc.body.appendChild(tb.el);
  const tray = tb.el.querySelector(".taskbar__tray");
  const [fsButton, calmEl, clockEl] = tray.children;
  return { doc, tb, tray, fsButton, calmEl, clockEl };
}

const countdownEl = (f) => f.tray.querySelector(".taskbar__countdown");

// Taskbar plus a started Countdown controller with injected clock and sources.
function fixture(opts = {}) {
  const f = mountTaskbar();
  const clock = makeClock();
  const visibility = makeVisibility();
  const announced = [];
  let ended = 0;
  const cc = createCountdownClock({
    taskbar: f.tb,
    announce: (text) => announced.push(text),
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    isCalm: isCalmMode,
    onCalmModeChange,
    isHidden: () => false,
    onVisibilityChange: visibility.subscribe,
    onEnded: () => ended++,
    ...opts,
  });
  return { ...f, clock, visibility, announced, cc, endedCount: () => ended };
}

// Tear down the controller and the Taskbar (clears the Taskbar clock interval).
function cleanup(f) {
  f.cc?.destroy();
  f.tb.destroy();
}

// ---- Taskbar and controller checks (task 8.7) -------------------------------

test("tray order with and without the Countdown_Display (R8.14, R8.15)", () => {
  const f = mountTaskbar();
  try {
    assert.deepEqual(f.tray.children, [f.fsButton, f.calmEl, f.clockEl]);
    assert.equal(f.calmEl, f.tb.calmEl);
    assert.equal(f.clockEl, f.tb.clockEl);

    f.tb.showCountdown("10:00", "Countdown: 10:00 left");
    const cd = countdownEl(f);
    assert.ok(cd);
    assert.deepEqual(f.tray.children, [f.fsButton, f.calmEl, cd, f.clockEl]);

    // A second show reuses the one element.
    f.tb.showCountdown("09:59", "Countdown: 09:59 left");
    assert.equal(f.tray.querySelectorAll(".taskbar__countdown").length, 1);
    assert.deepEqual(f.tray.children, [f.fsButton, f.calmEl, cd, f.clockEl]);

    f.tb.hideCountdown();
    assert.deepEqual(f.tray.children, [f.fsButton, f.calmEl, f.clockEl]);
    assert.equal(countdownEl(f), null);
  } finally {
    f.tb.destroy();
  }
});

test("controller start shows 10:00 before the clock with role timer (R8.4, R8.14, R8.16)", () => {
  const f = fixture();
  try {
    const cd = countdownEl(f);
    assert.ok(cd);
    assert.deepEqual(f.tray.children, [f.fsButton, f.calmEl, cd, f.clockEl]);
    assert.equal(cd.tagName, "SPAN");
    assert.equal(cd.getAttribute("role"), "timer");
    assert.equal(cd.textContent, "10:00");
    assert.match(cd.getAttribute("aria-label"), /10:00/);
    assert.equal(f.clock.activeCount(), 1);
  } finally {
    cleanup(f);
  }
});

test("start announcement is made once (R8.16)", () => {
  const f = fixture();
  try {
    assert.deepEqual(f.announced, [START_TEXT]);
    f.clock.advance(30_000);
    f.cc.setDialogOpen(true);
    f.cc.setDialogOpen(false);
    f.clock.advance(5_000);
    assert.deepEqual(f.announced, [START_TEXT]);
  } finally {
    cleanup(f);
  }
});

test("display updates at least once per second and the label follows (R8.4, R8.5, R8.16)", () => {
  const f = fixture();
  try {
    assert.ok(f.clock.periods.length === 1 && f.clock.periods[0] <= 1000);
    const cd = countdownEl(f);
    for (let s = 1; s <= 5; s++) {
      f.clock.advance(1000);
      const text = formatCountdown(COUNTDOWN_MS - s * 1000);
      assert.equal(cd.textContent, text);
      assert.match(cd.getAttribute("aria-label"), new RegExp(text));
    }
    assert.equal(cd.textContent, "09:55");
    assert.equal(f.cc.getState().remainingMs, COUNTDOWN_MS - 5000);
  } finally {
    cleanup(f);
  }
});

test("setDialogOpen(true) pauses and false resumes (R8.6)", () => {
  const f = fixture();
  try {
    f.clock.advance(2000);
    f.cc.setDialogOpen(true);
    const cd = countdownEl(f);
    f.clock.advance(60_000);
    assert.equal(cd.textContent, "09:58");
    assert.equal(f.cc.getState().remainingMs, COUNTDOWN_MS - 2000);

    f.cc.setDialogOpen(false);
    f.clock.advance(1000);
    assert.equal(f.cc.getState().remainingMs, COUNTDOWN_MS - 3000);
    assert.equal(cd.textContent, "09:57");
  } finally {
    cleanup(f);
  }
});

test("hidden page pauses and hidden time does not count later (R8.7)", () => {
  const f = fixture();
  try {
    assert.equal(f.visibility.isSubscribed(), true);
    f.clock.advance(1000);
    f.visibility.fire(true);
    f.clock.advance(120_000);
    assert.equal(f.cc.getState().remainingMs, COUNTDOWN_MS - 1000);
    assert.equal(countdownEl(f).textContent, "09:59");

    f.visibility.fire(false);
    f.clock.advance(1000);
    assert.equal(f.cc.getState().remainingMs, COUNTDOWN_MS - 2000);
    assert.equal(countdownEl(f).textContent, "09:58");
  } finally {
    cleanup(f);
  }
});

test("Calm_Mode shows the current time without counting (R8.8)", () => {
  applyCalmMode(false);
  const f = fixture();
  try {
    f.clock.advance(4000);
    applyCalmMode(true);
    const cd = countdownEl(f);
    f.clock.advance(90_000);
    assert.equal(cd.textContent, "09:56");
    assert.match(cd.getAttribute("aria-label"), /09:56/);
    assert.equal(f.cc.getState().remainingMs, COUNTDOWN_MS - 4000);
    assert.ok(f.tray.children.includes(cd));

    applyCalmMode(false);
    f.clock.advance(1000);
    assert.equal(cd.textContent, "09:55");
  } finally {
    cleanup(f);
  }
});

test("a Countdown started under Calm_Mode shows 10:00 and does not count (R8.8)", () => {
  applyCalmMode(true);
  const f = fixture();
  try {
    f.clock.advance(30_000);
    assert.equal(countdownEl(f).textContent, "10:00");
    assert.equal(f.cc.getState().remainingMs, COUNTDOWN_MS);
  } finally {
    cleanup(f);
  }
});

test("Reduced_Motion keeps the normal counting rate (R8.9)", () => {
  globalThis.matchMedia = (query) => ({
    matches: /prefers-reduced-motion:\s*reduce/.test(query),
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  });
  assert.equal(globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches, true);
  const f = fixture();
  try {
    f.clock.advance(10_000);
    assert.equal(f.cc.getState().remainingMs, COUNTDOWN_MS - 10_000);
    assert.equal(countdownEl(f).textContent, "09:50");
  } finally {
    cleanup(f);
  }
});

test("stops at 00:00 with one onEnded and one end announcement, still visible (R8.10)", () => {
  const f = fixture();
  try {
    f.clock.advance(COUNTDOWN_MS);
    const cd = countdownEl(f);
    assert.ok(cd);
    assert.equal(cd.textContent, "00:00");
    assert.match(cd.getAttribute("aria-label"), /00:00/);
    assert.deepEqual(f.tray.children, [f.fsButton, f.calmEl, cd, f.clockEl]);
    assert.equal(f.endedCount(), 1);
    assert.deepEqual(f.announced, [START_TEXT, END_TEXT]);
    assert.equal(f.clock.activeCount(), 0);

    // Later events do not report the end again.
    f.clock.advance(60_000);
    f.cc.setDialogOpen(true);
    f.cc.setDialogOpen(false);
    f.visibility.fire(true);
    f.visibility.fire(false);
    assert.equal(f.endedCount(), 1);
    assert.deepEqual(f.announced, [START_TEXT, END_TEXT]);
    assert.equal(cd.textContent, "00:00");
  } finally {
    cleanup(f);
  }
});

test("stop() removes the display, leaves no interval, and is idempotent (R8.12, R8.15)", () => {
  const f = fixture();
  try {
    f.clock.advance(3000);
    f.cc.stop();
    assert.equal(countdownEl(f), null);
    assert.deepEqual(f.tray.children, [f.fsButton, f.calmEl, f.clockEl]);
    assert.equal(f.clock.activeCount(), 0);
    assert.equal(f.visibility.isSubscribed(), false);

    f.cc.stop();
    f.cc.destroy();
    assert.equal(f.visibility.unsubscribed(), 1);
    assert.deepEqual(f.tray.children, [f.fsButton, f.calmEl, f.clockEl]);

    // Later sources and calls change nothing and announce nothing.
    applyCalmMode(true);
    f.cc.setDialogOpen(true);
    f.clock.advance(COUNTDOWN_MS);
    assert.equal(countdownEl(f), null);
    assert.equal(f.endedCount(), 0);
    assert.deepEqual(f.announced, [START_TEXT]);
  } finally {
    cleanup(f);
  }
});

test("destroy() removes the display and leaves no interval (R8.13, R8.15)", () => {
  const f = fixture();
  try {
    f.clock.advance(1000);
    f.cc.destroy();
    assert.equal(countdownEl(f), null);
    assert.deepEqual(f.tray.children, [f.fsButton, f.calmEl, f.clockEl]);
    assert.equal(f.clock.activeCount(), 0);
    f.cc.destroy();
    assert.equal(f.visibility.unsubscribed(), 1);
    f.clock.advance(COUNTDOWN_MS);
    assert.equal(f.endedCount(), 0);
  } finally {
    cleanup(f);
  }
});

test("the .taskbar__countdown rule declares no transition or animation (R8.9)", () => {
  const css = readFileSync(new URL("../styles/endings.css", import.meta.url), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel]) =>
    sel.includes(".taskbar__countdown")
  );
  assert.ok(rules.length >= 1);
  for (const [, sel, body] of rules) {
    assert.doesNotMatch(body, /\b(transition|animation)[\w-]*\s*:/, sel.trim());
  }
});

// ---- Desktop-level checks (task 12.6) ---------------------------------------
// The real Desktop owns the Countdown (design.md "os/desktop.js", Countdown
// owner). Requirements 8.2, 8.3, 8.6, 8.10, 8.11, 8.13, 20.2.
// Import declarations are hoisted, so they may sit in this appended section.
import { mountDesktop } from "../src/os/desktop.js";
import { defaultProgress } from "../src/game/progress.js";

// Progress at Chapter_Level 0 to 6.
function lateProgressAt(level) {
  const p = defaultProgress();
  for (let n = 1; n <= 6; n++) p[`chapter${n}Complete`] = level >= n;
  return p;
}

// Runner the puzzle dialog can hold; no test here clicks Run.
const idleRunner = () => ({
  status: "ready",
  onStatusChange: null,
  run: () => Promise.resolve({ stdout: "" }),
  restart: () => Promise.resolve(),
});

// In-memory localStorage, so "Reset game" never touches a real store.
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

// Mounts the real Desktop on a fake DOM. The fake clock stands in for
// setInterval (the Countdown and the Taskbar clock) and for `now`, so
// clock.activeCount() counts every interval the Desktop left running.
// Runs fn(f), then destroys the Desktop and restores the globals.
function withLateDesktop(level, fn) {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  const clock = makeClock();
  const realSetInterval = globalThis.setInterval;
  const realClearInterval = globalThis.clearInterval;
  globalThis.setInterval = clock.setTimer;
  globalThis.clearInterval = clock.clearTimer;
  const restoreStorage = stubStorage();

  const visibility = makeVisibility();
  const announced = [];
  const saves = [];
  let stored = lateProgressAt(level);
  let ended = 0;
  let resets = 0;
  const root = doc.createElement("div");
  doc.body.appendChild(root);
  const desktop = mountDesktop(root, {
    doc,
    progress: structuredClone(stored),
    runner: idleRunner(),
    loadProgress: () => structuredClone(stored),
    saveProgress: (p) => {
      saves.push(structuredClone(p));
      stored = structuredClone(p);
    },
    screen: () => ({ width: 1280, height: 720 }),
    announce: (text) => announced.push(text),
    now: clock.now,
    isHidden: () => false,
    onVisibilityChange: visibility.subscribe,
    onCountdownEnded: () => ended++,
    onReset: () => resets++,
  });
  const tray = desktop.element.querySelector(".taskbar__tray");
  const f = {
    doc,
    desktop,
    clock,
    visibility,
    announced,
    saves,
    tray,
    baseline: clock.activeCount(), // the Taskbar clock only
    endedCount: () => ended,
    resetCount: () => resets,
    stored: () => stored,
  };
  try {
    fn(f);
  } finally {
    desktop.destroy();
    globalThis.setInterval = realSetInterval;
    globalThis.clearInterval = realClearInterval;
    restoreStorage();
  }
}

const deskCountdown = (f) => f.tray.querySelector(".taskbar__countdown");
const deskWindowIds = (f) => Object.keys(f.desktop.wm.getState().windows).sort();
const deskDialogs = (f) => f.desktop.dialogLayer.querySelectorAll(".unlock-dialog").length;
const deskClick = (f, className) =>
  f.desktop.dialogLayer
    .find((e) => (e.className || "").split(/\s+/).includes(className))
    .dispatch("click");

// Status class of every row in the File_Explorer, by file id.
function explorerStatuses(f) {
  const rows = f.desktop.element.querySelectorAll("div.explorer__item");
  assert.ok(rows.length > 0, "the File_Explorer is open");
  return Object.fromEntries(
    rows.map((row) => [row.dataset.fileId, (/explorer__item--(\w+)/.exec(row.className) || [])[1]])
  );
}

test("Desktop: markShown at Chapter_Level 5 shows 10:00 before the clock (R8.2)", () => {
  withLateDesktop(5, (f) => {
    assert.equal(deskCountdown(f), null, "nothing before the Desktop_Shown_Event");
    assert.equal(f.clock.activeCount(), f.baseline);

    f.desktop.markShown();
    const cd = deskCountdown(f);
    assert.ok(cd);
    assert.equal(cd.textContent, "10:00");
    assert.equal(cd.getAttribute("role"), "timer");
    assert.equal(f.tray.children.at(-2), cd, "directly before the clock");
    assert.equal(f.clock.activeCount(), f.baseline + 1);
    assert.deepEqual(f.announced.filter((t) => t === START_TEXT), [START_TEXT]);

    // A second markShown starts nothing new.
    f.desktop.markShown();
    assert.equal(f.tray.querySelectorAll(".taskbar__countdown").length, 1);
    assert.equal(f.clock.activeCount(), f.baseline + 1);
  });
});

for (const level of [0, 1, 2, 3, 4, 6]) {
  test(`Desktop: Chapter_Level ${level} shows no Countdown_Display (R8.3)`, () => {
    withLateDesktop(level, (f) => {
      f.desktop.markShown();
      assert.equal(deskCountdown(f), null);
      assert.equal(f.clock.activeCount(), f.baseline);
      f.clock.advance(COUNTDOWN_MS + 1000);
      assert.equal(deskCountdown(f), null);
      assert.equal(f.endedCount(), 0);
      assert.ok(!f.announced.includes(START_TEXT));
    });
  });
}

test("Desktop: a Desktop_Dialog opened by the Desktop pauses the Countdown (R8.6)", () => {
  withLateDesktop(5, (f) => {
    f.desktop.markShown();
    f.clock.advance(2000);
    const cd = deskCountdown(f);
    assert.equal(cd.textContent, "09:58");

    // Not_Available_Dialog: send_evidence.exe needs trace.exe first.
    assert.equal(f.desktop.openFile("send_evidence.exe").kind, "unavailable");
    assert.equal(deskDialogs(f), 1);
    f.clock.advance(60_000);
    assert.equal(cd.textContent, "09:58");
    deskClick(f, "unlock-dialog__close");
    assert.equal(deskDialogs(f), 0);
    f.clock.advance(1000);
    assert.equal(cd.textContent, "09:57");

    // Puzzle_Dialog: trace.exe is the Chapter 6 puzzle at level 5.
    assert.equal(f.desktop.openFile("trace.exe").kind, "puzzle");
    assert.equal(deskDialogs(f), 1);
    f.clock.advance(90_000);
    assert.equal(cd.textContent, "09:57");
    deskClick(f, "puzzle__cancel");
    assert.equal(deskDialogs(f), 0);
    f.clock.advance(1000);
    assert.equal(cd.textContent, "09:56");
    assert.equal(f.endedCount(), 0);
  });
});

test("Desktop: reaching zero is cosmetic and onCountdownEnded runs once (R8.10, R8.11)", () => {
  withLateDesktop(5, (f) => {
    f.desktop.openApp("explorer");
    assert.equal(f.desktop.openFile("door_log.csv").kind, "notes");
    f.desktop.markShown();

    const progressBefore = structuredClone(f.desktop.getProgress());
    const storedBefore = structuredClone(f.stored());
    const savesBefore = f.saves.length;
    const windowsBefore = deskWindowIds(f);
    const statusesBefore = explorerStatuses(f);
    assert.ok(windowsBefore.includes("file:door_log.csv"));

    f.clock.advance(COUNTDOWN_MS);
    const cd = deskCountdown(f);
    assert.ok(cd, "stays visible at zero");
    assert.equal(cd.textContent, "00:00");
    assert.equal(f.endedCount(), 1);
    assert.deepEqual(f.announced.filter((t) => t === END_TEXT), [END_TEXT]);
    assert.equal(f.clock.activeCount(), f.baseline, "the Countdown interval is cleared");

    // No Progress field, no file lock, no closed window.
    assert.equal(f.saves.length, savesBefore);
    assert.deepEqual(f.desktop.getProgress(), progressBefore);
    assert.deepEqual(f.stored(), storedBefore);
    assert.deepEqual(deskWindowIds(f), windowsBefore);
    assert.deepEqual(explorerStatuses(f), statusesBefore);
    assert.equal(deskDialogs(f), 0);

    // Later time, dialogs, and markShown report nothing more.
    f.clock.advance(60_000);
    f.desktop.openFile("send_evidence.exe");
    deskClick(f, "unlock-dialog__close");
    f.desktop.markShown();
    assert.equal(f.endedCount(), 1);
    assert.equal(deskCountdown(f).textContent, "00:00");
    assert.equal(f.saves.length, savesBefore);
  });
});

test("Desktop: destroy() removes the display and leaves no timers (R8.13)", () => {
  withLateDesktop(5, (f) => {
    f.desktop.markShown();
    f.clock.advance(1000);
    assert.ok(deskCountdown(f));

    f.desktop.destroy();
    assert.equal(deskCountdown(f), null);
    assert.equal(f.clock.activeCount(), 0, "no Countdown or Taskbar interval left");
    assert.equal(f.visibility.isSubscribed(), false);

    f.clock.advance(COUNTDOWN_MS);
    assert.equal(f.endedCount(), 0);
    assert.ok(!f.announced.includes(END_TEXT));
  });
});

test('Desktop: "Reset game" removes the display and leaves no Countdown timer (R8.13)', () => {
  withLateDesktop(5, (f) => {
    f.desktop.markShown();
    f.clock.advance(1000);
    assert.ok(deskCountdown(f));

    f.desktop.element.querySelector(".reset-button").dispatch("click");
    f.desktop.element.querySelector(".reset-yes").dispatch("click");
    assert.equal(f.resetCount(), 1);
    assert.equal(deskCountdown(f), null);
    assert.equal(f.clock.activeCount(), f.baseline, "only the Taskbar clock is left");
    assert.equal(f.visibility.isSubscribed(), false);

    f.clock.advance(COUNTDOWN_MS);
    assert.equal(deskCountdown(f), null);
    assert.equal(f.endedCount(), 0);
    assert.ok(!f.announced.includes(END_TEXT));
  });
});
