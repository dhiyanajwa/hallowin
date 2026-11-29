// Test harness for the Thought_Engine and (from task 7.2) the Thought_Bubble shell.
// Not a test file (no .test.js suffix), so `node --test` does not run it.
//
// Parts:
//   createVirtualClock   fake now/setTimer/clearTimer, shared by every runner
//   createDueTracker     independent Due_Times from event times and close times,
//                        written from the requirements (R1.1, R2.1 to R2.6, R8.1,
//                        R8.7, R8.8). It never calls thoughtEngine.js.
//   runEngineTimeline    the engine runner: stepThought + nextWakeAt in the same
//                        wake loop as the shell (design.md "os/thoughtBubble.js", Loop)
//   createFakeStore      one serialized save, optional failing saves, a log of saves
//   createFakeVisibility fake Visibility_Source with set(hidden) and subscriber counts
//   createShellSim       the shell runner: real installThoughtBubble on tests/fakeDom.js,
//                        the virtual clock, the real createScareGate, and reloads
//   runShellTimeline     createShellSim + a timeline (see "the shell runner" below)
//
// Engine runner loop, per input:
//   1. ctx = { now, typing, progress } (one typing read per step, recorded);
//   2. result = stepThought(state, event, ctx);
//   3. result.closed is recorded, then result.showId, then result.recordedIds;
//   4. the one wake timer is rescheduled at nextWakeAt(state, ctx); it sends { type: "tick" }.
// Install builds createThoughtState({ shownIds, now }) and sends the install-time
// { type: "visibility", hidden } step, as the shell does.
//
// Timeline entries are applied in order. Each entry first advances the clock by `dt`
// (due timers fire in time order; timers due at the target time fire before the
// entry), then applies its parts in this order:
//   { progress: { chapter1Complete: true } }   merge into the session Progress (no step)
//   { typing: true | false }                   set the isTyping() reading (no step;
//                                              the shell has no keydown step either)
//   { event: { type: "desktopShown" } }        one step with that event (any value)
// An entry with only `dt` lets time and timers run. Add a trailing { dt: N } entry
// to let pending starts and closes happen.
//
// runEngineTimeline returns:
//   starts       [{ id, t, seq, dueAt, source, offerSeq }]  dueAt is the tracker's
//                Due_Time (null when the tracker saw no accepted offer for the id)
//   closes       [{ id, t, seq, reason }]   reason "timeout", "dismiss", or "dialog"
//   offers       [{ id, t, seq, dueAt, source, front }]  accepted offers in order;
//                source "trigger", "catchUp", or "follower" (front: true)
//   recorded     [{ id, t, seq }]  ids added to shownIds without a bubble
//   typingReads  [t]  time of every typing read (one per step)
//   wakes        [t]  time of every wake tick
//   trace        one entry per step or setting change, starting with the install:
//                { t, seq, kind: "install"|"step"|"set", input, typing, showId,
//                  closed, recordedIds, hold, wakeAt, state, progress }
//                `state` is the engine state after the entry; `hold` is
//                holdReason(state, ctx) after it; `progress` the Progress used.
//   state, progress, end   final engine state, session Progress, and clock time
//
// `seq` is the trace index of the step. Several steps can share a time, so use seq
// (not t) for "before or after in the same millisecond".

import { createThoughtState, stepThought, nextWakeAt, holdReason } from "../src/game/thoughtEngine.js";
import { installThoughtBubble } from "../src/os/thoughtBubble.js";
import { createScareGate } from "../src/game/scares.js";
import {
  PROGRESS_KEYS,
  defaultProgress,
  serializeProgress,
  deserializeProgress,
  resetProgressObject,
  updateProgress,
} from "../src/game/progress.js";
import { makeDoc, keyEvent } from "./fakeDom.js";

const TICK = Object.freeze({ type: "tick" });

// Requirement constants, written here so the tracker does not read the engine.
const DELAY_MS = 1000; // Thought_Delay
const GAP_MS = 1000; // Thought_Gap

// More fires than this at one instant means a wake loop in the engine.
const MAX_FIRES_PER_INSTANT = 1000;

// --- virtual clock ---

// Fake clock with setTimer/clearTimer. Timers fire in (time, creation) order.
export function createVirtualClock(start = 0) {
  let now = start;
  let nextId = 0;
  const timers = new Map();

  // Earliest timer due at or before `limit`, or null.
  function nextDue(limit) {
    let best = null;
    for (const [id, timer] of timers) {
      if (timer.at > limit) continue;
      if (best === null || timer.at < best.at || (timer.at === best.at && id < best.id)) {
        best = { id, ...timer };
      }
    }
    return best;
  }

  // Fires due timers up to `target`, then sets the clock to `target`.
  function advanceTo(target) {
    let instant = now;
    let firesAtInstant = 0;
    for (let due = nextDue(target); due !== null; due = nextDue(target)) {
      timers.delete(due.id);
      now = Math.max(now, due.at);
      firesAtInstant = now === instant ? firesAtInstant + 1 : 1;
      instant = now;
      if (firesAtInstant > MAX_FIRES_PER_INSTANT) {
        throw new Error(`thoughtSim: more than ${MAX_FIRES_PER_INSTANT} timer fires at t=${now}`);
      }
      due.fn();
    }
    now = Math.max(now, target);
  }

  return {
    now: () => now,
    setTimer(fn, ms) {
      nextId += 1;
      const delay = Number.isFinite(ms) && ms > 0 ? ms : 0;
      timers.set(nextId, { at: now + delay, fn });
      return nextId;
    },
    clearTimer(id) {
      timers.delete(id);
    },
    clearAll() {
      timers.clear();
    },
    pending: () => timers.size,
    // Due times of the pending timers, earliest first.
    pendingTimes: () => [...timers.values()].map((t) => t.at).sort((a, b) => a - b),
    advanceTo,
    advanceBy(ms) {
      advanceTo(now + (Number.isFinite(ms) && ms > 0 ? ms : 0));
    },
  };
}

// --- independent model of the thoughts (R1.1, R8.1) ---

// Literal copy of the R1.1 triggers and Leaders, with the R8.1 catch-up level.
// t-desktop's catch-up (tutorialComplete or level 1) is never used by the walk,
// because desktopShown offers t-desktop directly.
const MODEL = Object.freeze([
  { id: "t-desktop", trigger: "desktopShown", level: 0 },
  { id: "t-diary", trigger: "diaryOpenedAfterSolve", level: 1 },
  { id: "t-teamlink", after: "t-diary", level: 1 },
  { id: "t-messages", trigger: "fileOpenedAfterSolve", fileId: "messages.db", level: 2 },
  { id: "t-underneath", after: "t-messages", level: 2 },
  { id: "t-contacts", trigger: "fileOpenedAfterSolve", fileId: "contacts.zip", level: 3 },
  { id: "t-checkaddress", after: "t-contacts", level: 3 },
  { id: "t-private", trigger: "fileOpenedAfterSolve", fileId: "Private/", level: 4 },
  { id: "t-lookdeeper", after: "t-private", level: 4 },
  { id: "t-doorlog", trigger: "fileOpenedAfterSolve", fileId: "door_log.csv", level: 5 },
  { id: "t-trace", trigger: "fileOpenedAfterSolve", fileId: "trace.exe", level: 6 },
  { id: "t-choice", after: "t-trace", level: 6 },
]);

const MODEL_IDS = Object.freeze(MODEL.map((m) => m.id));

function modelOf(id) {
  return MODEL.find((m) => m.id === id) || null;
}

// Follower id of a Leader, or null.
export function modelFollowerOf(id) {
  const entry = MODEL.find((m) => m.after === id);
  return entry ? entry.id : null;
}

// True when the id is a Follower_Thought.
export function isFollowerId(id) {
  const entry = modelOf(id);
  return entry !== null && entry.after !== undefined;
}

const CHAPTER_FLAGS = Object.freeze([
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
]);

// Chapter_Level oracle: flags exactly true in order; a throwing read stops the chain.
export function oracleChapterLevel(progress) {
  if (progress === null || typeof progress !== "object") return 0;
  let level = 0;
  for (const key of CHAPTER_FLAGS) {
    let value;
    try {
      value = progress[key];
    } catch {
      break;
    }
    if (value !== true) break;
    level += 1;
  }
  return level;
}

// Reads event.type and event.fileId once. A throwing read gives { ok: false }.
function readEvent(event) {
  if (event === null || typeof event !== "object") return { ok: false };
  try {
    const type = event.type;
    const fileId = type === "fileOpenedAfterSolve" ? event.fileId : undefined;
    return { ok: true, type, fileId };
  } catch {
    return { ok: false };
  }
}

// --- independent Due_Time tracker ---

// Tracks accepted offers from event times and close times only.
// An id is accepted by its first offer: once offered it is queued, visible,
// shown, or recorded, and nothing makes it unknown again (no Reset in a run).
// Call order inside one step: noteEvent, noteClose, noteStart, noteRecorded.
export function createDueTracker(initialShownIds = []) {
  const known = new Set();
  const shown = new Set();
  let visible = null;
  const offers = [];
  const starts = [];
  const closes = [];
  const recorded = [];

  const list = Array.isArray(initialShownIds) ? initialShownIds : [];
  for (const id of list) {
    if (MODEL_IDS.includes(id)) {
      known.add(id);
      shown.add(id);
    }
  }

  function accept(id, t, seq, dueAt, source, front = false) {
    if (!modelOf(id) || known.has(id)) return;
    known.add(id);
    offers.push({ id, t, seq, dueAt, source, front });
  }

  // Desktop_Shown catch-up walk of R8.7 in catalog order, after t-desktop.
  function catchUp(t, seq, progress) {
    const level = oracleChapterLevel(progress);
    for (const entry of MODEL) {
      if (entry.id === "t-desktop" || known.has(entry.id) || level < entry.level) continue;
      if (entry.after !== undefined && (!shown.has(entry.after) || visible === entry.after)) continue;
      accept(entry.id, t, seq, t + DELAY_MS, "catchUp");
    }
  }

  // Offers made by one input event at time t (R2.1 to R2.4, R8.7, R8.8).
  function noteEvent(event, t, seq, progress) {
    const read = readEvent(event);
    if (!read.ok) return;
    if (read.type === "desktopShown") {
      accept("t-desktop", t, seq, t + DELAY_MS, "trigger");
      catchUp(t, seq, progress);
    } else if (read.type === "diaryOpenedAfterSolve") {
      accept("t-diary", t, seq, t + DELAY_MS, "trigger");
    } else if (read.type === "fileOpenedAfterSolve" && typeof read.fileId === "string") {
      for (const entry of MODEL) {
        if (entry.trigger === "fileOpenedAfterSolve" && entry.fileId === read.fileId) {
          accept(entry.id, t, seq, t + DELAY_MS, "trigger");
        }
      }
    }
  }

  // A close at time t brings the Follower to the front with dueAt = t + gap (R2.6).
  function noteClose(id, t, seq, reason) {
    closes.push({ id, t, seq, reason });
    if (visible === id) visible = null;
    const follower = modelFollowerOf(id);
    if (follower !== null) accept(follower, t, seq, t + GAP_MS, "follower", true);
  }

  // Records a start with the Due_Time of its accepted offer.
  function noteStart(id, t, seq) {
    const offer = offers.find((o) => o.id === id) || null;
    const record = {
      id,
      t,
      seq,
      dueAt: offer ? offer.dueAt : null,
      source: offer ? offer.source : null,
      offerSeq: offer ? offer.seq : null,
    };
    starts.push(record);
    shown.add(id);
    known.add(id);
    visible = id;
    return record;
  }

  // Ids added to shownIds without a bubble (the ending rule).
  function noteRecorded(ids, t, seq) {
    for (const id of Array.isArray(ids) ? ids : []) {
      recorded.push({ id, t, seq });
      shown.add(id);
      known.add(id);
    }
  }

  return {
    offers,
    starts,
    closes,
    recorded,
    noteEvent,
    noteClose,
    noteStart,
    noteRecorded,
    isKnown: (id) => known.has(id),
    isShown: (id) => shown.has(id),
    visibleId: () => visible,
  };
}

// --- small helpers for property tests ---

// Ids in start order.
export function startOrder(result) {
  return result.starts.map((s) => s.id);
}

// Start and close records merged in seq order (close before start at the same seq).
export function bubbleLog(result) {
  const entries = [
    ...result.closes.map((c) => ({ ...c, type: "close" })),
    ...result.starts.map((s) => ({ ...s, type: "start" })),
  ];
  return entries.sort((a, b) => a.seq - b.seq || (a.type === "close" ? -1 : 1));
}

// Highest number of started-but-not-closed bubbles at any point of the run.
export function maxVisible(result) {
  let open = 0;
  let max = 0;
  for (const entry of bubbleLog(result)) {
    open += entry.type === "start" ? 1 : -1;
    max = Math.max(max, open);
  }
  return max;
}

// Merges a progress patch into the session Progress. A hostile value is replaced.
function mergeProgress(progress, patchValue) {
  try {
    return { ...progress, ...patchValue };
  } catch {
    return { ...patchValue };
  }
}

// --- the engine runner ---

// Runs a timeline through the shell's wake loop on the pure engine. Options:
//   start      clock start (default 0)
//   shownIds   saved shownThoughtIds for createThoughtState (default [])
//   progress   session Progress passed as ctx.progress (default {})
//   typing     initial isTyping() reading (default false)
//   hidden     install-time isPageHidden() reading (default false)
export function runEngineTimeline(timeline, options = {}) {
  const {
    start = 0,
    shownIds = [],
    progress: initialProgress = {},
    typing: initialTyping = false,
    hidden = false,
  } = options;

  const clock = createVirtualClock(start);
  const tracker = createDueTracker(shownIds);
  let progress = initialProgress;
  let typing = initialTyping === true;
  let state = createThoughtState({ shownIds, now: clock.now() });
  let wakeTimer = null;

  const out = { typingReads: [], wakes: [], trace: [] };
  const nextSeq = () => out.trace.length;

  // The shell's ctx: one typing read per step.
  function ctx() {
    const now = clock.now();
    out.typingReads.push(now);
    return { now, typing, progress };
  }

  function pushTrace(kind, input, c, extra = {}) {
    out.trace.push({
      t: c.now,
      seq: out.trace.length,
      kind,
      input,
      typing: c.typing,
      showId: null,
      closed: null,
      recordedIds: [],
      hold: holdReason(state, c),
      wakeAt: null,
      ...extra,
      state,
      progress: c.progress,
    });
  }

  // One wake timer at nextWakeAt; it sends a tick. Returns the wake time.
  function scheduleWake(c) {
    if (wakeTimer !== null) clock.clearTimer(wakeTimer);
    wakeTimer = null;
    const at = nextWakeAt(state, c);
    if (at === null) return null;
    wakeTimer = clock.setTimer(() => {
      wakeTimer = null;
      out.wakes.push(clock.now());
      run(TICK, { wake: true });
    }, at - c.now);
    return at;
  }

  // The shell's run(event): step, apply closed, then showId, then recordedIds, then wake.
  function run(event, input = { event }) {
    const c = ctx();
    const seq = nextSeq();
    tracker.noteEvent(event, c.now, seq, c.progress);
    const result = stepThought(state, event, c);
    state = result.state;
    if (result.closed) tracker.noteClose(result.closed.id, c.now, seq, result.closed.reason);
    if (result.showId !== null) tracker.noteStart(result.showId, c.now, seq);
    tracker.noteRecorded(result.recordedIds, c.now, seq);
    const wakeAt = scheduleWake(c);
    pushTrace("step", input, c, {
      showId: result.showId,
      closed: result.closed,
      recordedIds: [...result.recordedIds],
      wakeAt,
    });
  }

  // Applies one timeline entry (see the header for the order of its parts).
  function apply(entry) {
    if (entry === null || typeof entry !== "object") return;
    const dt = Number.isFinite(entry.dt) && entry.dt > 0 ? entry.dt : 0;
    clock.advanceTo(clock.now() + dt);
    const hasProgress = entry.progress !== null && typeof entry.progress === "object";
    if (hasProgress) progress = mergeProgress(progress, entry.progress);
    if (typeof entry.typing === "boolean") typing = entry.typing;
    if (hasProgress || typeof entry.typing === "boolean") {
      pushTrace("set", entry, { now: clock.now(), typing, progress });
    }
    if (Object.prototype.hasOwnProperty.call(entry, "event")) run(entry.event, entry);
  }

  // Install: the shell sends the install-time visibility reading as its first step.
  pushTrace("install", null, { now: clock.now(), typing, progress });
  run({ type: "visibility", hidden: hidden === true }, { install: true });
  for (const entry of Array.isArray(timeline) ? timeline : []) apply(entry);

  return {
    starts: tracker.starts,
    closes: tracker.closes,
    offers: tracker.offers,
    recorded: tracker.recorded,
    typingReads: out.typingReads,
    wakes: out.wakes,
    trace: out.trace,
    state,
    progress,
    end: clock.now(),
  };
}

// --- fake store ---

// Keys whose values differ between two Progress objects, with the new values.
// For a save through updateProgress this is the effective patch.
function progressDiff(before, after) {
  const patch = {};
  for (const key of PROGRESS_KEYS) {
    const a = before === null || before === undefined ? undefined : before[key];
    const b = after === null || after === undefined ? undefined : after[key];
    if (JSON.stringify(a) !== JSON.stringify(b)) patch[key] = b;
  }
  return patch;
}

// One serialized save, never real localStorage. Options:
//   initial   Progress object, raw JSON string, or null (nothing stored, default)
//   failing   every save throws until setFailing(false) (default false)
// load() returns deserializeProgress of the stored string (defaults when empty).
// saverFor(writer, meta) returns a save function that logs each call to `saves`:
//   { writer, ok, loaded, saved, patch, stored, ...meta() }
// `loaded` is the result of the last load() (updateProgress loads right before it
// saves), `patch` the keys that differ from it, `stored` the Progress after a
// successful save (absent when ok is false). A failing save throws after logging.
export function createFakeStore({ initial = null, failing = false } = {}) {
  const toRaw = (value) => {
    if (value === null || value === undefined) return null;
    return typeof value === "string" ? value : serializeProgress(value);
  };
  let raw = toRaw(initial);
  let failAll = failing === true;
  let failCount = 0;
  let lastLoaded = null;
  let loads = 0;
  const saves = [];

  // Stored Progress without counting a load.
  const peek = () => (raw === null ? defaultProgress() : deserializeProgress(raw));

  function load() {
    loads += 1;
    lastLoaded = peek();
    return lastLoaded;
  }

  function saverFor(writer = "other", meta = () => ({})) {
    return (progress) => {
      const fail = failAll || failCount > 0;
      if (!failAll && failCount > 0) failCount -= 1;
      const record = {
        writer,
        ok: !fail,
        loaded: lastLoaded,
        saved: progress,
        patch: progressDiff(lastLoaded, progress),
        ...meta(),
      };
      saves.push(record);
      if (fail) throw new Error("QuotaExceededError");
      raw = serializeProgress(progress);
      record.stored = peek();
    };
  }

  return {
    load,
    peek,
    save: saverFor("other"),
    saverFor,
    saves,
    raw: () => raw,
    setRaw(value) {
      raw = toRaw(value);
    },
    setFailing(value) {
      failAll = value === true;
    },
    // The next n saves throw (n >= 1).
    failNext(n = 1) {
      failCount = Number.isInteger(n) && n > 0 ? n : 0;
    },
    isFailing: () => failAll || failCount > 0,
    // Reset game: keep only calmMode (resetProgressObject).
    reset() {
      raw = serializeProgress(resetProgressObject(peek()));
    },
    remove() {
      raw = null;
    },
    loadCount: () => loads,
  };
}

// --- fake Visibility_Source ---

// Same shape as main.js's visibilitySource: isPageHidden() and subscribe(fn) -> unsubscribe.
//   set(hidden)       stores hidden === true and calls every subscriber with it
//   report(value)     calls every subscriber with any value (state unchanged)
//   setThrowing(on)   isPageHidden() throws while on
//   counts            { reads, subscribes, unsubscribes, reports }; an unsubscribe
//                     function counts once, however often it is called
// Subscriber errors are not caught, so a throwing shell shows up in the test.
export function createFakeVisibility({ hidden = false } = {}) {
  let current = hidden === true;
  let throwing = false;
  let subs = [];
  const counts = { reads: 0, subscribes: 0, unsubscribes: 0, reports: 0 };

  function report(value) {
    counts.reports += 1;
    for (const sub of subs.slice()) {
      if (subs.includes(sub)) sub.fn(value);
    }
  }

  return {
    isPageHidden() {
      counts.reads += 1;
      if (throwing) throw new Error("isPageHidden failed");
      return current;
    },
    subscribe(fn) {
      const sub = { fn };
      subs.push(sub);
      counts.subscribes += 1;
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        subs = subs.filter((s) => s !== sub);
        counts.unsubscribes += 1;
      };
    },
    set(value) {
      current = value === true;
      report(current);
    },
    report,
    setThrowing(value) {
      throwing = value === true;
    },
    isHidden: () => current,
    subscriberCount: () => subs.length,
    counts,
  };
}

// --- the shell runner ---

// createShellSim(options) installs the real Thought_Bubble on a fake DOM. Options:
//   start          clock start (default 0); or `clock` to share a createVirtualClock
//   stored         initial stored Progress (object, JSON string, or null)
//   failSaves      every save throws from the start (default false)
//   hidden         initial fake Visibility_Source reading (default false)
//   calm           initial Calm_Mode (default false)
//   reducedMotion  initial Reduced_Motion (default false)
//   install        extra installThoughtBubble options, spread last (overriding a
//                  recorded callback turns its recording off)
//
// Each shell gets: host = div.desktop in doc.body (bubbles only), the session
// Progress loaded from the store (the Desktop's copy; getProgress returns it and
// onShownChange writes shownThoughtIds into it, like desktop.setShownThoughtIds),
// a fresh createScareGate({ now: clock.now, isCalmMode }) whose isTyping is the
// injected isTyping, and the shared fake Visibility_Source. doc.body also holds
// `outside` (button.desktop-icon, a focus target outside the bubble) and
// `fallbackEl` (div.icon-grid, focused by focusFallback).
//
// Records (sim.records, also in result()). `seq` is one counter over all records,
// so it orders records that share a millisecond. `shell` is the shell index,
// `epoch` the number of Resets before that shell.
//   starts         { id, t, seq, shell, epoch, el, fade, calm, reducedMotion, hidden,
//                    dialogOpen, typing, sessionIdsBefore, progress } at the moment
//                  the bubble element is appended to host. hidden/dialogOpen/typing
//                  are the sim's own readings (fake source, dialog events, gate).
//   closes         { id, reason, t, seq, shell, epoch, el } from getState().lastClose
//                  ("timeout", "dismiss", or "dialog"); a destroy is not a close
//   announcements  { text, t, shell }
//   typingCalls    [t]  time of every injected isTyping() call
//   shownChanges   { ids, t, seq, shell, epoch }  onShownChange calls
//   saves          store records of the "bubble" and "desktop" writers, with
//                  t, seq, shell, epoch, and (bubble only) stateIds: the engine's
//                  shownIds at save time
//   focusFallbacks { t, shell }
//   notified       { event, t, seq, shell }  every notify() call
//   keystrokes     [t]   gate.noteKeystroke() calls
//   visibilityChanges { hidden, t, seq }  set(hidden) calls (and raw reports)
//   dialogs        { open, t, seq }  dialog state changes seen in notified events
//   destroys, reloads, resets   { t, seq, shell } / { t, seq, from, to }
export function createShellSim(options = {}) {
  const {
    start = 0,
    clock: sharedClock = null,
    stored = null,
    failSaves = false,
    hidden = false,
    calm = false,
    reducedMotion = false,
    install: extraInstall = {},
  } = options;

  const clock = sharedClock || createVirtualClock(start);
  const store = createFakeStore({ initial: stored, failing: failSaves });
  const visibility = createFakeVisibility({ hidden });
  const doc = makeDoc();
  const host = doc.createElement("div");
  host.className = "desktop";
  const outside = doc.createElement("button");
  outside.className = "desktop-icon";
  const fallbackEl = doc.createElement("div");
  fallbackEl.className = "icon-grid";
  doc.body.append(host, outside, fallbackEl);

  const flags = { calm: calm === true, reducedMotion: reducedMotion === true, dialogOpen: false };
  const throwing = { isTyping: false, announce: false, onShownChange: false, focusFallback: false };
  const records = {
    starts: [],
    closes: [],
    announcements: [],
    typingCalls: [],
    shownChanges: [],
    saves: store.saves, // the store's own log (all writers)
    focusFallbacks: [],
    notified: [],
    keystrokes: [],
    visibilityChanges: [],
    dialogs: [],
    destroys: [],
    reloads: [],
    resets: [],
  };
  const shells = [];
  let current = null;
  let epoch = 0;
  let seq = 0;
  const nextSeq = () => seq++;

  const isBubble = (el) =>
    !!el && typeof el.className === "string" && el.className.split(/\s+/).includes("thought-bubble");
  const bubbleElements = () => host.children.filter(isBubble);
  const currentBubble = () =>
    host.children.find((el) => isBubble(el) && !el.classList.contains("is-leaving")) || null;

  // Engine shownIds of a shell, or null before install returns and after destroy.
  function stateIds(entry) {
    const state = entry && entry.api ? entry.api.getState() : null;
    return state && Array.isArray(state.shownIds) ? [...state.shownIds] : null;
  }

  // Records a close the shell's engine made since the last look.
  function observeClose(entry) {
    if (!entry || !entry.api || entry.destroyed) return;
    const state = entry.api.getState();
    const last = state ? state.lastClose : null;
    if (!last || last === entry.lastClose) return;
    entry.lastClose = last;
    const startRec = [...records.starts].reverse().find((s) => s.shell === entry.index && s.id === last.id);
    records.closes.push({
      id: last.id,
      reason: last.reason,
      t: clock.now(),
      seq: nextSeq(),
      shell: entry.index,
      epoch: entry.epoch,
      el: startRec ? startRec.el : null,
    });
  }

  const observe = () => observeClose(current);

  // Bubble starts are recorded when the shell appends the element to host.
  host.appendChild = (child) => {
    const out = Object.getPrototypeOf(host).appendChild.call(host, child);
    if (isBubble(child) && current) {
      observeClose(current); // a close in the same step comes first
      records.starts.push({
        id: child.dataset.thoughtId,
        t: clock.now(),
        seq: nextSeq(),
        shell: current.index,
        epoch: current.epoch,
        el: child,
        fade: child.classList.contains("thought-bubble--fade"),
        calm: flags.calm,
        reducedMotion: flags.reducedMotion,
        hidden: visibility.isHidden(),
        dialogOpen: flags.dialogOpen,
        typing: current.gate.isTyping(),
        sessionIdsBefore: [...current.sessionIds],
        progress: current.session,
      });
    }
    return out;
  };

  // Shell timers: after each callback, look for a close it made.
  const setTimer = (fn, ms) =>
    clock.setTimer(() => {
      fn();
      observe();
    }, ms);
  const clearTimer = (id) => clock.clearTimer(id);

  function installShell() {
    const session = store.load();
    const entry = {
      index: shells.length,
      epoch,
      api: null,
      gate: createScareGate({ now: clock.now, isCalmMode: () => flags.calm }),
      session,
      sessionIds: Array.isArray(session.shownThoughtIds) ? [...session.shownThoughtIds] : [],
      lastClose: null,
      destroyed: false,
    };
    shells.push(entry);
    current = entry;
    const meta = (writer) => () => {
      observeClose(entry);
      return {
        t: clock.now(),
        seq: nextSeq(),
        shell: entry.index,
        epoch: entry.epoch,
        ...(writer === "bubble" ? { stateIds: stateIds(entry) } : {}),
      };
    };
    entry.desktopSave = store.saverFor("desktop", meta("desktop"));
    entry.api = installThoughtBubble({
      host,
      doc,
      announce: (text) => {
        records.announcements.push({ text, t: clock.now(), shell: entry.index });
        if (throwing.announce) throw new Error("announce failed");
      },
      isTyping: () => {
        records.typingCalls.push(clock.now());
        if (throwing.isTyping) throw new Error("isTyping failed");
        return entry.gate.isTyping();
      },
      visibility,
      isCalm: () => flags.calm,
      prefersReducedMotion: () => flags.reducedMotion,
      loadProgress: store.load,
      saveProgress: store.saverFor("bubble", meta("bubble")),
      getProgress: () => entry.session,
      onShownChange: (ids) => {
        const copy = Array.isArray(ids) ? [...ids] : [];
        records.shownChanges.push({ ids: copy, t: clock.now(), seq: nextSeq(), shell: entry.index, epoch: entry.epoch });
        entry.sessionIds = [...copy];
        entry.session = { ...entry.session, shownThoughtIds: [...copy] };
        if (throwing.onShownChange) throw new Error("onShownChange failed");
      },
      focusFallback: () => {
        records.focusFallbacks.push({ t: clock.now(), shell: entry.index });
        if (throwing.focusFallback) throw new Error("focusFallback failed");
        fallbackEl.focus();
      },
      now: clock.now,
      setTimer,
      clearTimer,
      ...extraInstall,
    });
    observe();
    return entry;
  }

  function destroyShell() {
    if (!current || current.destroyed) return;
    observe();
    current.api.destroy();
    current.destroyed = true;
    records.destroys.push({ t: clock.now(), seq: nextSeq(), shell: current.index });
  }

  // --- actions (each one looks for closes afterward) ---

  // Tracks the Desktop_Dialog state from dialogOpened/dialogClosed events.
  function trackDialog(event) {
    let type;
    try {
      type = event !== null && typeof event === "object" ? event.type : undefined;
    } catch {
      type = undefined;
    }
    const open = type === "dialogOpened" ? true : type === "dialogClosed" ? false : null;
    if (open === null || open === flags.dialogOpen) return;
    flags.dialogOpen = open;
    records.dialogs.push({ open, t: clock.now(), seq: nextSeq() });
  }

  // Sends any value to the current shell's notify (also after destroy).
  function notify(event) {
    trackDialog(event);
    records.notified.push({ event, t: clock.now(), seq: nextSeq(), shell: current.index });
    current.api.notify(event);
    observe();
  }

  const dialog = (open) => notify({ type: open ? "dialogOpened" : "dialogClosed" });

  // Desktop order: persist endingChosen, then report the choice.
  function ending(choice) {
    setProgress({ endingChosen: choice });
    notify({ type: "endingChosen", choice });
  }

  // A Desktop Progress change: merged into the session copy and saved through
  // updateProgress with the "desktop" writer (it may fail like any save).
  function setProgress(patchValue) {
    if (patchValue === null || typeof patchValue !== "object") return;
    current.session = mergeProgress(current.session, patchValue);
    updateProgress(patchValue, { load: store.load, save: current.desktopSave });
    observe();
  }

  function keystroke() {
    current.gate.noteKeystroke();
    records.keystrokes.push(clock.now());
  }

  function setHidden(value) {
    records.visibilityChanges.push({ hidden: value === true, t: clock.now(), seq: nextSeq() });
    visibility.set(value === true);
    observe();
  }

  function reportVisibility(value) {
    records.visibilityChanges.push({ hidden: visibility.isHidden(), report: value, t: clock.now(), seq: nextSeq() });
    visibility.report(value);
    observe();
  }

  // Moves focus like a browser: focusout on the old element (with relatedTarget),
  // focusin on the new one, then the document focusin listeners.
  function moveFocus(target) {
    const prev = doc.activeElement;
    if (prev === target) return;
    if (prev && typeof prev.dispatch === "function") {
      prev.dispatch("focusout", { target: prev, relatedTarget: target || null });
      observe();
    }
    if (!target) {
      doc.activeElement = null;
      return;
    }
    target.focus();
    target.dispatch("focusin", { target, relatedTarget: prev || null });
    doc.dispatch("focusin", { target, relatedTarget: prev || null });
    observe();
  }

  // Bubble interactions act on the current (not fading) bubble; false when none.
  function onBubble(fn) {
    const el = currentBubble();
    if (!el) return false;
    const result = fn(el);
    observe();
    return result === undefined ? true : result;
  }

  const pointer = (inside) => onBubble((el) => void el.dispatch(inside ? "pointerenter" : "pointerleave"));
  const click = () => onBubble((el) => void el.dispatch("click"));
  // Returns the dispatched event (check defaultPrevented), or false without a bubble.
  const key = (name) => onBubble((el) => el.dispatch("keydown", keyEvent(name)));
  const focusBubble = () => onBubble((el) => void moveFocus(el));
  const focusOutside = (target = outside) => moveFocus(target);

  // Page reload: destroy, then a new shell from the stored Progress. The dialog
  // state and focus start fresh; the gate is new, so typing ends.
  function reload() {
    const from = current.index;
    destroyShell();
    flags.dialogOpen = false;
    doc.activeElement = null;
    const entry = installShell();
    records.reloads.push({ t: clock.now(), seq: nextSeq(), from, to: entry.index });
  }

  // Reset game: destroy, reset the store (calmMode only), then a new shell.
  function reset() {
    const from = current.index;
    destroyShell();
    store.reset();
    epoch += 1;
    flags.dialogOpen = false;
    doc.activeElement = null;
    const entry = installShell();
    records.resets.push({ t: clock.now(), seq: nextSeq(), from, to: entry.index });
  }

  function setThrowing(map) {
    if (map === null || typeof map !== "object") return;
    for (const name of Object.keys(throwing)) {
      if (typeof map[name] === "boolean") throwing[name] = map[name];
    }
    if (typeof map.isPageHidden === "boolean") visibility.setThrowing(map.isPageHidden);
  }

  // --- timeline ---

  // One timeline entry. After `dt`, parts apply in this order:
  //   progress {..}  calm bool  reducedMotion bool  failSaves bool  failNext n
  //   throwing {..}  keystroke true  hidden bool  visibilityReport any
  //   dialog "open"|"close"  ending "A"|"B"  event any  pointer "enter"|"leave"
  //   focus "bubble"|"outside"|"none"  click true  key "Enter"|"Escape"|...
  //   reload true  reset true
  function apply(entry) {
    if (entry === null || typeof entry !== "object") return;
    const has = (name) => Object.prototype.hasOwnProperty.call(entry, name);
    const dt = Number.isFinite(entry.dt) && entry.dt > 0 ? entry.dt : 0;
    clock.advanceTo(clock.now() + dt);
    if (has("progress")) setProgress(entry.progress);
    if (typeof entry.calm === "boolean") flags.calm = entry.calm;
    if (typeof entry.reducedMotion === "boolean") flags.reducedMotion = entry.reducedMotion;
    if (typeof entry.failSaves === "boolean") store.setFailing(entry.failSaves);
    if (has("failNext")) store.failNext(entry.failNext);
    if (has("throwing")) setThrowing(entry.throwing);
    if (entry.keystroke) keystroke();
    if (typeof entry.hidden === "boolean") setHidden(entry.hidden);
    if (has("visibilityReport")) reportVisibility(entry.visibilityReport);
    if (entry.dialog === "open" || entry.dialog === "close") dialog(entry.dialog === "open");
    if (entry.ending === "A" || entry.ending === "B") ending(entry.ending);
    if (has("event")) notify(entry.event);
    if (entry.pointer === "enter" || entry.pointer === "leave") pointer(entry.pointer === "enter");
    if (entry.focus === "bubble") focusBubble();
    else if (entry.focus === "outside") focusOutside();
    else if (entry.focus === "none") moveFocus(null);
    if (entry.click) click();
    if (typeof entry.key === "string") key(entry.key);
    if (entry.reload) reload();
    if (entry.reset) reset();
  }

  function run(timeline) {
    for (const entry of Array.isArray(timeline) ? timeline : []) apply(entry);
    return result();
  }

  function result() {
    return {
      ...records,
      bubbleSaves: store.saves.filter((s) => s.writer === "bubble"),
      shells,
      sessionIds: [...current.sessionIds],
      session: current.session,
      state: current.api.getState(),
      stored: store.peek(),
      end: clock.now(),
    };
  }

  installShell();

  return {
    clock,
    store,
    visibility,
    doc,
    host,
    outside,
    fallbackEl,
    flags,
    records,
    shells,
    current: () => current,
    api: () => current.api,
    gate: () => current.gate,
    state: () => current.api.getState(),
    session: () => current.session,
    sessionIds: () => [...current.sessionIds],
    currentBubble,
    bubbleElements,
    notify,
    dialog,
    ending,
    setProgress,
    keystroke,
    setHidden,
    reportVisibility,
    moveFocus,
    pointer,
    click,
    key,
    focusBubble,
    focusOutside,
    reload,
    reset,
    destroy: destroyShell,
    setCalm(value) {
      flags.calm = value === true;
    },
    setReducedMotion(value) {
      flags.reducedMotion = value === true;
    },
    setFailing: (value) => store.setFailing(value),
    failNext: (n) => store.failNext(n),
    setThrowing,
    advance: (ms) => clock.advanceBy(ms),
    advanceTo: (t) => clock.advanceTo(t),
    apply,
    run,
    result,
  };
}

// Runs a timeline on a new shell sim (options as createShellSim) and returns
// result(): the records above plus saves, bubbleSaves, shells, the last shell's
// sessionIds, session, and engine state, the stored Progress, and the end time.
export function runShellTimeline(timeline, options = {}) {
  return createShellSim(options).run(timeline);
}
