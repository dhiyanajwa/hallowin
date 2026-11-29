// Feature: hallowin-chapters-2-3, Property 5: A Quest_Toast and the Corvin_Message_Toast are never visible together
// **Validates: Requirements 5.12**
//
// Real installAtmosphere and installQuestNotifier share one fake-DOM toast
// host, one fake clock and timer queue, and a real Scare_Gate, wired as in
// src/main.js: onToastChange -> wallpaperShown / wallpaperClosed, and
// isWallpaperToastVisible -> atmosphere.isToastVisible().

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { makeDoc, keyEvent } from "./fakeDom.js";
import { createScareGate, setScareGate, clearScares, TYPING_WINDOW_MS } from "../src/game/scares.js";
import { installAtmosphere, RETRY_DELAY_MS, TOAST_TIMEOUT_MS } from "../src/os/atmosphere.js";
import { installQuestNotifier } from "../src/os/questNotifier.js";
import { WALLPAPER_GAP_MIN_MS, WALLPAPER_GAP_MAX_MS } from "../src/game/questEngine.js";
import { defaultProgress } from "../src/game/progress.js";
import { FILES } from "../src/game/files.js";

beforeEach(() => clearScares());

const FLAGS = Object.freeze(["chapter1Complete", "chapter2Complete", "chapter3Complete"]);
const FILE_IDS = Object.freeze(FILES.map((file) => file.id));
const copy = (v) => JSON.parse(JSON.stringify(v));

const isQuestToast = (el) => el.classList.contains("quest-toast");
const isCorvinToast = (el) => el.classList.contains("toast--message");

// --- harness ---

function setup(startLevel) {
  clearScares();
  const doc = makeDoc();
  const s = {
    clock: 5_000_000,
    calm: false,
    level: startLevel,
    violation: null,
    stats: { questShows: 0, corvinShows: 0, preempted: 0, questAfterCorvin: 0 },
    lastCorvinClose: -Infinity,
  };
  let nextId = 1;
  const timers = new Map();
  const calmListeners = new Set();
  const gate = createScareGate({ now: () => s.clock, isCalmMode: () => s.calm });
  setScareGate(gate);

  // Progress with the chapter flags of the current level, and a store for shownQuestIds.
  const progress = () => {
    const p = defaultProgress();
    FLAGS.forEach((key, i) => {
      p[key] = i < s.level;
    });
    return p;
  };
  let stored = progress();

  const fail = (msg) => {
    if (s.violation === null) s.violation = msg;
  };
  const toastHost = doc.createElement("div");
  doc.body.append(toastHost);
  s.toastHost = toastHost;
  s.both = () => toastHost.children.some(isQuestToast) && toastHost.children.some(isCorvinToast);

  let atmosphere = null;
  let quests = null;

  // Checks inside every append: no Quest_Toast while an Atmosphere Toast is up,
  // and never both kinds in the host.
  const realAppend = toastHost.append.bind(toastHost);
  toastHost.append = (...nodes) => {
    for (const n of nodes) {
      if (isQuestToast(n)) {
        s.stats.questShows += 1;
        if (atmosphere && atmosphere.isToastVisible()) fail(`Quest_Toast appended at ${s.clock} while an Atmosphere Toast is visible`);
        const gap = s.clock - s.lastCorvinClose;
        if (gap >= WALLPAPER_GAP_MIN_MS && gap <= WALLPAPER_GAP_MAX_MS) s.stats.questAfterCorvin += 1;
      }
      if (isCorvinToast(n)) s.stats.corvinShows += 1;
    }
    realAppend(...nodes);
    if (s.both()) fail(`both toasts in the host after append at ${s.clock}`);
  };

  // Same wiring as main.js: the notifier does not exist yet while the atmosphere installs.
  const notify = (event) => {
    if (quests) quests.notify(event);
  };
  const setTimer = (fn, ms) => {
    const id = nextId++;
    timers.set(id, { fn, at: s.clock + ms });
    return id;
  };
  const clearTimer = (id) => timers.delete(id);

  atmosphere = installAtmosphere({
    dimEl: doc.createElement("div"),
    toastHost,
    doc,
    setTimer,
    clearTimer,
    playSound: () => {},
    onCalmModeChange: (fn) => {
      calmListeners.add(fn);
      return () => calmListeners.delete(fn);
    },
    onToastChange: (visible) => {
      if (visible && toastHost.children.some(isQuestToast)) s.stats.preempted += 1;
      if (!visible) s.lastCorvinClose = s.clock; // only Corvin toasts are requested here
      notify({ type: visible ? "wallpaperShown" : "wallpaperClosed" });
    },
  });
  quests = installQuestNotifier({
    toastHost,
    doc,
    announce: () => {},
    isTyping: () => gate.isTyping(),
    loadProgress: () => copy(stored),
    saveProgress: (p) => {
      stored = copy(p);
    },
    getProgress: () => ({ ...progress(), shownQuestIds: stored.shownQuestIds }),
    isWallpaperToastVisible: () => atmosphere.isToastVisible(),
    now: () => s.clock,
    setTimer,
    clearTimer,
  });
  s.atmosphere = atmosphere;
  s.quests = quests;

  // Runs due timers in time order (ties by creation), then lands on now + ms.
  s.advance = (ms) => {
    const end = s.clock + ms;
    for (let guard = 0; guard < 10_000; guard += 1) {
      let due = null;
      for (const entry of timers) {
        if (entry[1].at <= end && (!due || entry[1].at < due[1].at)) due = entry;
      }
      if (!due) break;
      timers.delete(due[0]);
      s.clock = Math.max(s.clock, due[1].at);
      due[1].fn();
      if (s.both()) fail(`both toasts in the host after a timer at ${s.clock}`);
    }
    s.clock = end;
  };
  // A keystroke as in the browser: the notifier's capture listener, then main.js notes it.
  s.key = () => {
    doc.dispatch("keydown", keyEvent("a"));
    gate.noteKeystroke();
  };
  s.setCalm = (on) => {
    s.calm = on;
    calmListeners.forEach((fn) => fn(on));
  };
  // Clicks the close button of the first host child matching `pred`.
  s.closeWhere = (pred) => {
    const el = toastHost.children.find(pred);
    const btn = el && el.querySelector(".toast__close");
    if (btn) btn.dispatch("click");
  };
  return s;
}

// The event the Desktop sends after solving the puzzle of a level.
function solveEvent(level) {
  if (level <= 1) return { type: "diaryOpenedAfterSolve" };
  if (level === 2) return { type: "fileOpenedAfterSolve", fileId: "messages.db" };
  return { type: "fileOpenedAfterSolve", fileId: "contacts.zip" };
}

function apply(s, e) {
  switch (e.k) {
    case "desktopShown":
    case "dialogOpened":
    case "dialogClosed":
      s.quests.notify({ type: e.k });
      break;
    case "file":
      s.quests.notify({ type: "fileOpenedAfterSolve", fileId: e.fileId });
      break;
    case "solve": {
      // Success_Flow: next chapter flag, its after-solve event, and for
      // Chapter 2 the Corvin request, in either order.
      s.level = Math.min(3, s.level + 1);
      const event = solveEvent(s.level);
      const corvin = s.level === 2 && e.corvin;
      if (corvin && e.corvinFirst) s.atmosphere.requestCorvinMessage();
      s.quests.notify(event);
      if (corvin && !e.corvinFirst) s.atmosphere.requestCorvinMessage();
      break;
    }
    case "corvin":
      s.atmosphere.requestCorvinMessage();
      break;
    case "key":
      s.key();
      break;
    case "burst":
      for (const gap of e.gaps) {
        s.advance(gap);
        s.key();
      }
      break;
    case "closeQuest":
      s.closeWhere(isQuestToast);
      break;
    case "closeCorvin":
      s.closeWhere(isCorvinToast);
      break;
    case "calm":
      s.setCalm(e.on);
      break;
    default:
      s.advance(e.ms);
  }
}

// --- generators ---

const advanceMs = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 500 }) },
  { weight: 3, arbitrary: fc.integer({ min: WALLPAPER_GAP_MIN_MS - 100, max: WALLPAPER_GAP_MAX_MS + 100 }) },
  { weight: 2, arbitrary: fc.integer({ min: RETRY_DELAY_MS - 50, max: RETRY_DELAY_MS + 50 }) },
  { weight: 2, arbitrary: fc.integer({ min: 0, max: TOAST_TIMEOUT_MS + 2_000 }) },
  { weight: 1, arbitrary: fc.integer({ min: 10_000, max: 70_000 }) },
);

const entryArb = fc.oneof(
  { weight: 3, arbitrary: fc.constant({ k: "desktopShown" }) },
  { weight: 3, arbitrary: fc.record({ k: fc.constant("file"), fileId: fc.constantFrom(...FILE_IDS) }) },
  { weight: 3, arbitrary: fc.record({ k: fc.constant("solve"), corvin: fc.boolean(), corvinFirst: fc.boolean() }) },
  { weight: 1, arbitrary: fc.constant({ k: "dialogOpened" }) },
  { weight: 1, arbitrary: fc.constant({ k: "dialogClosed" }) },
  { weight: 4, arbitrary: fc.constant({ k: "corvin" }) },
  { weight: 2, arbitrary: fc.constant({ k: "key" }) },
  {
    weight: 1,
    arbitrary: fc.record({
      k: fc.constant("burst"),
      gaps: fc.array(fc.integer({ min: 0, max: TYPING_WINDOW_MS - 1 }), { minLength: 1, maxLength: 4 }),
    }),
  },
  { weight: 2, arbitrary: fc.constant({ k: "closeQuest" }) },
  { weight: 2, arbitrary: fc.constant({ k: "closeCorvin" }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant("calm"), on: fc.boolean() }) },
  { weight: 5, arbitrary: fc.record({ k: fc.constant("advance"), ms: advanceMs }) },
);

const caseArb = fc.record({
  startLevel: fc.integer({ min: 0, max: 3 }),
  entries: fc.array(entryArb, { minLength: 1, maxLength: 40 }),
});

// --- tests ---

test("Property 5: a Quest_Toast and the Corvin_Message_Toast are never visible together", (t) => {
  const seen = { questShows: 0, corvinShows: 0, preempted: 0, questAfterCorvin: 0 };
  fc.assert(
    fc.property(caseArb, ({ startLevel, entries }) => {
      const s = setup(startLevel);
      try {
        for (const entry of entries) {
          apply(s, entry);
          assert.equal(s.violation, null);
          assert.ok(!s.both(), `both toasts in the host after ${JSON.stringify(entry)}`);
        }
        // Let every pending timer and queued Quest_Toast run.
        s.advance(100_000);
        assert.equal(s.violation, null);
        assert.ok(!s.both(), "both toasts in the host at the end");
      } finally {
        s.quests.destroy();
        s.atmosphere.destroy();
      }
      for (const key of Object.keys(seen)) if (s.stats[key] > 0) seen[key] += 1;
    }),
    { numRuns: 250 },
  );

  // The generator must reach the interesting interleavings.
  t.diagnostic(JSON.stringify(seen));
  assert.ok(seen.questShows >= 50, `only ${seen.questShows} runs showed a Quest_Toast`);
  assert.ok(seen.corvinShows >= 50, `only ${seen.corvinShows} runs showed the Corvin_Message_Toast`);
  assert.ok(seen.preempted >= 10, `only ${seen.preempted} runs had Corvin close a visible Quest_Toast`);
  assert.ok(seen.questAfterCorvin >= 5, `only ${seen.questAfterCorvin} runs showed a Quest_Toast after Corvin closed`);
});

test("example: Corvin closes the Quest_Toast, and the queued quest follows 900 to 1500 ms after Corvin closes", () => {
  const s = setup(1);
  // Chapter 2 solved: messages-unlocked shows, then Corvin arrives.
  apply(s, { k: "solve", corvin: true, corvinFirst: false });
  // Read children fresh each time: the fake DOM replaces the array on remove().
  const host = () => s.toastHost.children;
  assert.equal(host().length, 1);
  assert.ok(isCorvinToast(host()[0]), "Corvin replaced the Quest_Toast");
  // Corvin times out; contacts-zip waits for the gap.
  s.advance(TOAST_TIMEOUT_MS);
  assert.equal(host().length, 0);
  const closedAt = s.clock;
  for (let i = 0; i < 20 && host().length === 0; i += 1) s.advance(100);
  assert.equal(host().length, 1);
  assert.ok(isQuestToast(host()[0]));
  assert.equal(host()[0].dataset.questId, "contacts-zip");
  const gap = s.clock - closedAt;
  assert.ok(gap >= WALLPAPER_GAP_MIN_MS && gap <= WALLPAPER_GAP_MAX_MS + 100, `gap ${gap} ms`);
  s.quests.destroy();
  s.atmosphere.destroy();
});
