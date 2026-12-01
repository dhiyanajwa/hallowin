// Shared Desktop fixture for the hallowin-ending-polish tests (design.md
// "Testing Strategy"). Same approach as tests/endings.test.js: a fake DOM from
// fakeDom.js, a mocked setTimeout with a pending-timeout tracker, an
// `advance(ms, step)` helper, and option callbacks that log their calls.
// Not a test file: the name does not end in .test.js, so `node --test` skips it.
import { mock } from "node:test";
import { mountDesktop } from "../src/os/desktop.js";
import { defaultProgress, saveProgress as storeProgress } from "../src/game/progress.js";
import { renderNotes } from "../src/apps/notes.js";
import { applyCalmMode } from "../src/os/controls.js";
import { CHOICE_SEND, CHOICE_CLOSE, TYPE_INTERVAL_MS } from "../src/game/ending.js";
import { makeDoc } from "./fakeDom.js";

// ---- Ids and limits ----------------------------------------------------------

export const MIRA_WINDOW = "file:mira.txt";
export const UNKNOWN_WINDOW = "file:unknown.txt";
export const CREDITS_WINDOW = "ending:credits";
// Self-scheduling chains need steps no longer than one typing interval.
export const MAX_STEP_MS = TYPE_INTERVAL_MS;

// Option callbacks that log { name, args } into f.log, in call order.
export const HOOKS = [
  "onDialogOpen",
  "onDialogClose",
  "onEndingChosen",
  "showSignInToast",
  "showMiraToast",
  "noteKeystroke",
];

// Progress at Chapter_Level 6, so send_evidence.exe is unlocked.
export function progressAt6(extra = {}) {
  return {
    ...defaultProgress(),
    chapter1Complete: true,
    chapter2Complete: true,
    chapter3Complete: true,
    chapter4Complete: true,
    chapter5Complete: true,
    chapter6Complete: true,
    ...extra,
  };
}

// ---- localStorage stub (as in tests/countdownClock.test.js) ------------------

// In-memory localStorage, so "Reset game" never touches a real store.
// Returns { snapshot, writes, restore }.
export function stubStorage() {
  const had = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const store = new Map();
  let writes = 0;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    writable: true,
    value: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => {
        writes += 1;
        store.set(k, String(v));
      },
      removeItem: (k) => {
        writes += 1;
        store.delete(k);
      },
    },
  });
  return {
    snapshot: () => Object.fromEntries(store),
    writes: () => writes,
    restore: () => {
      if (had) Object.defineProperty(globalThis, "localStorage", had);
      else delete globalThis.localStorage;
    },
  };
}

// ---- Mocked timers -------------------------------------------------------------

// The installed timer state, or null. Only one fixture runs at a time.
let clock = null;

// Mocks setTimeout and wraps it with a tracker of pending timeouts.
// Each entry is { ms, dueAt, ending }; `ending` is true for an Ending_Timer
// (scheduled through the Desktop's endingLater, found on the call stack).
function installTimers() {
  const realSet = globalThis.setTimeout;
  const realClear = globalThis.clearTimeout;
  mock.timers.enable({ apis: ["setTimeout"] });
  const mockSet = globalThis.setTimeout;
  const mockClear = globalThis.clearTimeout;
  const pending = new Map();
  const state = { pending, now: 0 };
  globalThis.setTimeout = (cb, ms, ...args) => {
    const ending = /\bendingLater\b/.test(new Error().stack || "");
    const id = mockSet(() => {
      pending.delete(id);
      cb(...args);
    }, ms);
    pending.set(id, { ms, dueAt: state.now + (Number(ms) || 0), ending });
    return id;
  };
  globalThis.clearTimeout = (id) => {
    pending.delete(id);
    mockClear(id);
  };
  state.restore = () => {
    mock.timers.reset();
    globalThis.setTimeout = realSet;
    globalThis.clearTimeout = realClear;
  };
  clock = state;
  return state;
}

// One mocked tick. Only runs timers that were due before it started.
export function tick(ms) {
  if (!clock) throw new Error("tick() needs a mounted ending fixture");
  mock.timers.tick(ms);
  clock.now += ms;
}

// Advances in steps of `step` ms (at most MAX_STEP_MS), so timers scheduled
// by other timers also run (typing, credits -> titleCard -> titleLine).
export function advance(ms, step = 10) {
  if (!(step > 0 && step <= MAX_STEP_MS)) {
    throw new RangeError(`advance step must be in (0, ${MAX_STEP_MS}], got ${step}`);
  }
  for (let t = 0; t < ms; t += step) tick(Math.min(step, ms - t));
}

// ---- Desktop fixture -----------------------------------------------------------

// Mounts a Desktop on a fake DOM with mocked timers and a stubbed localStorage.
// Options:
//   progress       starting Progress (default progressAt6())
//   calm           Calm_Mode on at mount, through applyCalmMode (so setCalm can
//                  turn it off again) and in the stored progress for Reset
//   reducedMotion  doc.defaultView.matchMedia reports prefers-reduced-motion
//   miraToast      "present" (default), "missing" (no option), or "throwing"
//                  (logs the call, then throws)
//   signInToast    "present" (default) or "missing"
//   scrollHeight   number set on every Notes article, for scroll-to-end checks
// Returns f; call f.teardown() when done (withEndingDesktop does it for you).
export function setupEndingDesktop({
  progress = progressAt6(),
  calm = false,
  reducedMotion = false,
  miraToast = "present",
  signInToast = "present",
  scrollHeight,
} = {}) {
  const timers = installTimers();
  const storage = stubStorage();
  const prevDocument = globalThis.document;
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  if (reducedMotion) {
    doc.defaultView = { matchMedia: (q) => ({ matches: q.includes("reduce") }) };
  }
  globalThis.document = doc;
  // Stored progress for "Reset game", which keeps calmMode (resetProgress).
  storeProgress({ ...progress, calmMode: progress.calmMode === true || calm });
  if (calm) applyCalmMode(true);

  const root = doc.createElement("div");
  doc.body.appendChild(root);
  const log = []; // option callbacks of HOOKS, in call order
  const calls = []; // every option callback, including announce and saveProgress
  const announced = [];
  const saves = [];
  const notesCalls = [];
  let stored = structuredClone(progress);
  let resets = 0;

  const hooks = {};
  for (const name of HOOKS) {
    hooks[name] = (...args) => {
      log.push({ name, args });
      calls.push({ name, args });
    };
  }
  if (miraToast === "missing") delete hooks.showMiraToast;
  if (miraToast === "throwing") {
    const logged = hooks.showMiraToast;
    hooks.showMiraToast = (...args) => {
      logged(...args);
      throw new Error("showMiraToast failed (fixture)");
    };
  }
  if (signInToast === "missing") delete hooks.showSignInToast;

  const desktop = mountDesktop(root, {
    doc,
    progress: structuredClone(progress),
    runner: { status: "ready", run: () => Promise.resolve({ stdout: "" }), restart: () => Promise.resolve() },
    loadProgress: () => structuredClone(stored),
    saveProgress: (p) => {
      calls.push({ name: "saveProgress", args: [p] });
      saves.push(structuredClone(p));
      stored = structuredClone(p);
    },
    playSuccessChime: () => {},
    screen: () => ({ width: 1280, height: 720 }),
    announce: (text) => {
      calls.push({ name: "announce", args: [text] });
      announced.push(text);
    },
    onReset: (...args) => {
      calls.push({ name: "onReset", args });
      resets += 1;
    },
    renderers: {
      notes: (el, ctx) => {
        notesCalls.push(ctx);
        const article = renderNotes(el, ctx);
        if (typeof scrollHeight === "number") article.scrollHeight = scrollHeight;
        return article;
      },
    },
    ...hooks,
  });

  let tornDown = false;
  const f = {
    doc,
    root,
    desktop,
    log,
    calls,
    announced,
    saves,
    notesCalls,
    storage,
    pending: timers.pending,
    baseline: timers.pending.size, // pending timeouts right after mount
    stored: () => stored,
    resetCount: () => resets,
    now: () => timers.now,
    tick,
    advance,
    pendingCount: () => timers.pending.size,
    pendingEndingCount: () => [...timers.pending.values()].filter((t) => t.ending).length,
    pendingTimers: () => [...timers.pending.values()],
    setCalm: (on) => applyCalmMode(on === true),
    teardown() {
      if (tornDown) return;
      tornDown = true;
      try {
        desktop.destroy();
      } finally {
        applyCalmMode(false);
        timers.restore();
        if (clock === timers) clock = null;
        storage.restore();
        globalThis.document = prevDocument;
      }
    },
  };
  return f;
}

// Wraps a test body: mounts a fixture, runs fn(f), always tears it down.
export const withEndingDesktop = (opts, fn) => async () => {
  const f = setupEndingDesktop(opts);
  try {
    await fn(f);
  } finally {
    f.teardown();
  }
};

// Synchronous variant for property runs: returns fn(f), always tears down.
export function runEndingDesktop(opts, fn) {
  const f = setupEndingDesktop(opts);
  try {
    return fn(f);
  } finally {
    f.teardown();
  }
}

// ---- DOM query helpers -----------------------------------------------------------

export const cls = (name) => (e) => (e.className || "").split(/\s+/).includes(name);
export const windowIds = (f) => Object.keys(f.desktop.wm.getState().windows);
export const isWindowOpen = (f, id) => windowIds(f).includes(id);
export const windowEl = (f, id) =>
  f.desktop.element.querySelector(`div.window[data-window-id="${id}"]`);
export const titleBar = (f, id) => {
  const win = windowEl(f, id);
  return win ? win.querySelector("div.window__titlebar") : null;
};
export const lineTexts = (el) =>
  el ? el.querySelectorAll("p.notes-article__line").map((p) => p.textContent) : [];
// The Notes article inside a window, or null when the window is not open.
export const typedArticle = (f, id) => {
  const win = windowEl(f, id);
  return win ? win.querySelector("article.notes-article") : null;
};
// Shown_Text of a window: its line texts joined by "\n".
export const shownText = (f, id) => lineTexts(typedArticle(f, id)).join("\n");
export const desk = (f) => f.desktop.element.children[0];
export const isInert = (f) => desk(f).getAttribute("inert") === "";
export const icons = (f) => f.desktop.element.querySelectorAll("div.desktop-icon");
export const titleCard = (f) => f.desktop.element.find(cls("title-card"));
export const continueButton = (f) => f.desktop.element.find(cls("title-card__continue"));
export const endingB = (f) => f.desktop.element.find(cls("ending-b"));
export const dialogCount = (f) => f.desktop.dialogLayer.querySelectorAll(".unlock-dialog").length;
export const choiceButtons = (f) =>
  f.desktop.dialogLayer.querySelectorAll("button.unlock-dialog__choice");
// The topmost ancestor of an element (for a stand-in document-level listener).
export function topAncestor(el) {
  let n = el;
  while (n && n.parentNode) n = n.parentNode;
  return n;
}

// ---- Log helpers -------------------------------------------------------------

export const count = (f, name) => f.log.filter((e) => e.name === name).length;
export const argsOf = (f, name) => f.log.filter((e) => e.name === name).map((e) => e.args);

// ---- Actions -----------------------------------------------------------------

// Opens the Ending_Choice_Dialog through send_evidence.exe; throws if it did not open.
export function openChoice(f) {
  const route = f.desktop.openFile("send_evidence.exe");
  if (!route || route.kind !== "ending" || dialogCount(f) !== 1) {
    throw new Error(`send_evidence.exe did not open the Ending_Choice_Dialog (${route && route.kind})`);
  }
  return route;
}

// Chooses Ending_A ("Send the evidence") or Ending_B ("Close the laptop").
export function chooseEnding(f, choice) {
  openChoice(f);
  const label = choice === "A" ? CHOICE_SEND : CHOICE_CLOSE;
  const btn = choiceButtons(f).find((b) => b.textContent === label);
  if (!btn) throw new Error(`no "${label}" button`);
  btn.dispatch("click");
}

// A confirmed "Reset game": .reset-button, then .reset-yes.
export function resetGame(f) {
  f.desktop.element.querySelector(".reset-button").dispatch("click");
  f.desktop.element.querySelector(".reset-yes").dispatch("click");
}

// Focuses `el` and dispatches Enter on it; returns the event.
export function enterOn(el) {
  el.focus();
  return el.dispatch("keydown", { key: "Enter" });
}
