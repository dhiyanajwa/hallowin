// Pure test harness for the Quest_Engine, shared by Properties 1 to 9.
// Not a test file (no .test.js suffix), so `node --test` does not run it.
//
// It drives step() and nextWakeAt() on a fake clock the same way the
// Quest_Notifier loop does (design.md "os/questNotifier.js", Loop):
//   1. every input goes through step(state, event, ctx), with
//      ctx = { now, progress, typing: gate.isTyping() };
//   2. a closedId cancels the toast's auto-dismiss timer;
//   3. a showId saves shownQuestIds and starts the auto-dismiss timer
//      (TOAST_VISIBLE_MS), which later sends { type: 'toastClosed' };
//   4. one wake timer is (re)scheduled at nextWakeAt(); it sends { type: 'tick' }.
// A wake timer is also scheduled at install and after each reload.
//
// Timeline entries are applied in order. Each entry first advances the clock
// by `dt` (firing due timers in time order; timers due at the target time fire
// before the entry), then applies its parts in this order:
//   { progress: { chapter1Complete: true } }  merge into the session progress (no step)
//   { calm: true | false }                    set the gate's isCalmMode() (no step)
//   { reload: true }                          save, reload, fresh engine and gate
//   { keystroke: true }                       gate.noteKeystroke(), then an 'activity' step
//   { event: { type: 'dialogOpened' } }       one notifier step with that event
// An entry with only `dt` just lets time (and timers) run. Add a trailing
// { dt: N } entry to let pending shows, closes and reminders happen.
//
// runTimeline returns:
//   log            [{ t, seq, type: 'show', id }, { t, seq, type: 'close', id, cause }]
//                  cause: 'auto' (auto-dismiss), 'reload', or the closing event type
//   trace          one entry per step, reload or setting change, starting with
//                  the install entry at seq 0:
//                  { t, kind: 'install'|'step'|'reload'|'set', input, typing,
//                    showId, closedId, state, progress }
//                  `state` is the engine state after the entry, `progress` a copy
//                  of the session progress used for that step.
//   enqueues       [{ t, seq, id }] ids appended to the Quest_Queue, in order
//   drops          [{ t, seq, id }] queue heads dropped at show time (R3.6)
//   keystrokes     [{ t, seq }]
//   activity       [{ t, seq }] every 'activity' step (keystrokes included)
//   wallpaperCloses[{ t, seq }] 'wallpaperClosed' steps that closed a visible Wallpaper_Scare_Toast
//   becameVisible  [{ t, seq }] steps where the page went from hidden to visible
//   reloads        [{ t, seq }]
//   saves          [{ t, seq, json }] the string written on each reload
//   holds          { dialog, wallpaper, hidden, visible, queued } intervals
//                  (see intervalsWhere)
//   state, progress, end   final engine state, session progress and clock
//
// `seq` is the trace index of the step. Several entries can share a time, so
// use seq (not t) when "before or after in the same millisecond" matters.

import {
  createQuestState,
  reduce,
  step,
  nextWakeAt,
  TOAST_VISIBLE_MS,
} from "../src/game/questEngine.js";
import { createScareGate } from "../src/game/scares.js";
import {
  defaultProgress,
  serializeProgress,
  deserializeProgress,
  normalizeShownIds,
} from "../src/game/progress.js";

const TICK = Object.freeze({ type: "tick" });
const TOAST_CLOSED = Object.freeze({ type: "toastClosed" });

// More fires than this at one instant means a wake loop in the engine.
const MAX_FIRES_PER_INSTANT = 1000;

// --- fake clock and timers ---

// Fake clock with setTimer/clearTimer. Timers fire in (time, creation) order.
export function createFakeClock(start = 0) {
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
    // Fires due timers up to `target`, then sets the clock to `target`.
    advanceTo(target) {
      let instant = now;
      let firesAtInstant = 0;
      for (let due = nextDue(target); due !== null; due = nextDue(target)) {
        timers.delete(due.id);
        now = Math.max(now, due.at);
        firesAtInstant = now === instant ? firesAtInstant + 1 : 1;
        instant = now;
        if (firesAtInstant > MAX_FIRES_PER_INSTANT) {
          throw new Error(`questSim: more than ${MAX_FIRES_PER_INSTANT} timer fires at t=${now}`);
        }
        due.fn();
      }
      now = Math.max(now, target);
    },
  };
}

// --- small helpers ---

function eventType(event) {
  return event !== null && typeof event === "object" ? event.type : undefined;
}

function copyProgress(progress) {
  const ids = Array.isArray(progress.shownQuestIds) ? [...progress.shownQuestIds] : [];
  return { ...progress, shownQuestIds: ids };
}

// The R6.3/R6.4 pause states, written from the requirement (independent of the engine).
export function isIdlePaused(state) {
  return state.dialogOpen || state.visibleId !== null || state.queue.length > 0 || state.hidden;
}

// Intervals of consecutive trace entries whose post-state matches `pred`.
// Each is { start, end, startSeq, endSeq }; end and endSeq are Infinity while
// still open at the end of the run. Entry seq is inside when startSeq <= seq < endSeq.
export function intervalsWhere(result, pred) {
  const list = [];
  let open = null;
  result.trace.forEach((entry, seq) => {
    const on = !!pred(entry.state, entry);
    if (on && open === null) {
      open = { start: entry.t, startSeq: seq, end: Infinity, endSeq: Infinity };
    } else if (!on && open !== null) {
      open.end = entry.t;
      open.endSeq = seq;
      list.push(open);
      open = null;
    }
  });
  if (open !== null) list.push(open);
  return list;
}

// True when trace index `seq` lies inside one of the intervals.
export function coversSeq(intervals, seq) {
  return intervals.some((iv) => iv.startSeq <= seq && seq < iv.endSeq);
}

// Last record with record.seq <= seq, or null. Records are { t, seq, ... }.
export function lastAtOrBefore(records, seq) {
  let found = null;
  for (const record of records) {
    if (record.seq <= seq) found = record;
  }
  return found;
}

// Ids in show order.
export function shownOrder(result) {
  return result.log.filter((e) => e.type === "show").map((e) => e.id);
}

// Highest number of shown-but-not-closed toasts at any point of the log.
export function maxVisible(log) {
  let open = 0;
  let max = 0;
  for (const entry of log) {
    open += entry.type === "show" ? 1 : -1;
    max = Math.max(max, open);
  }
  return max;
}

// --- the simulator ---

// Runs a timeline through the notifier loop. Options:
//   start         clock start (default 0)
//   progress      partial progress merged onto defaultProgress()
//   calm          initial Calm_Mode flag for the gate (default false)
//   createGate    gate factory with the createScareGate signature (default the
//                 real one); null means no gate, so typing is always false
//   autoClose     auto-dismiss a shown toast (default true)
//   toastVisibleMs auto-dismiss delay (default TOAST_VISIBLE_MS)
export function runTimeline(timeline, options = {}) {
  const {
    start = 0,
    progress: initialProgress = {},
    calm = false,
    createGate = createScareGate,
    autoClose = true,
    toastVisibleMs = TOAST_VISIBLE_MS,
  } = options;

  const clock = createFakeClock(start);
  let progress = { ...defaultProgress(), ...initialProgress };
  let calmOn = calm === true;
  let gate = null;
  let state = null;
  let wakeTimer = null;
  let closeTimer = null;

  const out = {
    log: [],
    trace: [],
    enqueues: [],
    drops: [],
    keystrokes: [],
    activity: [],
    wallpaperCloses: [],
    becameVisible: [],
    reloads: [],
    saves: [],
  };

  // Seq the next trace entry will get.
  const nextSeq = () => out.trace.length;

  function newGate() {
    return createGate ? createGate({ now: clock.now, isCalmMode: () => calmOn }) : null;
  }

  // Same rule as the notifier: a throwing isTyping counts as typing.
  function readTyping() {
    if (!gate) return false;
    try {
      return !!gate.isTyping();
    } catch {
      return true;
    }
  }

  function ctx() {
    return { now: clock.now(), progress, typing: readTyping() };
  }

  function pushTrace(kind, input, c, extra = {}) {
    out.trace.push({
      t: c.now,
      kind,
      input,
      typing: c.typing,
      showId: null,
      closedId: null,
      ...extra,
      state,
      progress: copyProgress(progress),
    });
  }

  // One wake timer at nextWakeAt; it sends a tick.
  function scheduleWake(c) {
    if (wakeTimer !== null) clock.clearTimer(wakeTimer);
    wakeTimer = null;
    const at = nextWakeAt(state, c);
    if (at === null) return;
    wakeTimer = clock.setTimer(() => {
      wakeTimer = null;
      notify(TICK, { wake: true });
    }, at - c.now);
  }

  // Enqueues and drops of one step. reduce is pure, so re-running it here
  // only observes what step() did internally.
  function recordQueue(c, seq, before, event, result) {
    const reduced = reduce(reduce(before, event, c), TICK, c);
    for (const id of reduced.queue.slice(before.queue.length)) {
      out.enqueues.push({ t: c.now, seq, id });
    }
    const popped = reduced.queue.slice(0, reduced.queue.length - result.state.queue.length);
    const dropped = result.showId === null ? popped : popped.slice(0, -1);
    for (const id of dropped) out.drops.push({ t: c.now, seq, id });
  }

  function onClosed(t, seq, id, cause) {
    out.log.push({ t, seq, type: "close", id, cause });
    if (closeTimer !== null) clock.clearTimer(closeTimer);
    closeTimer = null;
  }

  // Save like updateProgress({ shownQuestIds }) does (ordered union), then
  // start the auto-dismiss timer.
  function onShown(t, seq, id) {
    out.log.push({ t, seq, type: "show", id });
    const ids = Array.isArray(progress.shownQuestIds) ? progress.shownQuestIds : [];
    progress = { ...progress, shownQuestIds: normalizeShownIds([...ids, ...state.shownIds]) };
    if (!autoClose) return;
    closeTimer = clock.setTimer(() => {
      closeTimer = null;
      notify(TOAST_CLOSED, { autoClose: true });
    }, toastVisibleMs);
  }

  // Event-type observations recorded before the step runs.
  function recordEvent(type, c, seq, before, event) {
    if (type === "activity") out.activity.push({ t: c.now, seq });
    // Only a close of a visible Wallpaper_Scare_Toast counts; stray closes are no-ops.
    if (type === "wallpaperClosed" && before.wallpaperVisible) {
      out.wallpaperCloses.push({ t: c.now, seq });
    }
    if (type === "visibility" && before.hidden && event.hidden === false) {
      out.becameVisible.push({ t: c.now, seq });
    }
  }

  // The notifier's notify(event).
  function notify(event, input = event) {
    const c = ctx();
    const seq = nextSeq();
    const before = state;
    const type = eventType(event);
    recordEvent(type, c, seq, before, event);
    const result = step(before, event, c);
    state = result.state;
    recordQueue(c, seq, before, event, result);
    const cause = input && input.autoClose ? "auto" : type;
    if (result.closedId !== null) onClosed(c.now, seq, result.closedId, cause);
    if (result.showId !== null) onShown(c.now, seq, result.showId);
    pushTrace("step", input, c, { showId: result.showId, closedId: result.closedId });
    scheduleWake(c);
  }

  // Fresh page: engine state from the saved shownQuestIds only (R3.5).
  function install(input) {
    gate = newGate();
    state = createQuestState({ shownIds: progress.shownQuestIds, now: clock.now() });
    const c = ctx();
    pushTrace(input ? "reload" : "install", input || null, c);
    scheduleWake(c);
  }

  // Reload: drop timers and the visible toast, serialize then deserialize progress.
  function reload(entry) {
    const t = clock.now();
    const seq = nextSeq();
    clock.clearAll();
    wakeTimer = null;
    closeTimer = null;
    if (state.visibleId !== null) out.log.push({ t, seq, type: "close", id: state.visibleId, cause: "reload" });
    const json = serializeProgress(progress);
    out.saves.push({ t, seq, json });
    progress = deserializeProgress(json);
    out.reloads.push({ t, seq });
    install(entry);
  }

  // Applies one timeline entry (see the header for the order of its parts).
  function apply(entry) {
    if (entry === null || typeof entry !== "object") return;
    const dt = Number.isFinite(entry.dt) && entry.dt > 0 ? entry.dt : 0;
    clock.advanceTo(clock.now() + dt);
    if (entry.progress && typeof entry.progress === "object") {
      progress = { ...progress, ...entry.progress };
    }
    if (typeof entry.calm === "boolean") calmOn = entry.calm;
    if (entry.progress || typeof entry.calm === "boolean") pushTrace("set", entry, ctx());
    if (entry.reload) reload(entry);
    if (entry.keystroke) {
      out.keystrokes.push({ t: clock.now(), seq: nextSeq() });
      if (gate) gate.noteKeystroke();
      notify({ type: "activity" }, entry);
    }
    if (Object.prototype.hasOwnProperty.call(entry, "event")) notify(entry.event, entry);
  }

  install(null);
  for (const entry of timeline) apply(entry);

  const result = { ...out, state, progress, end: clock.now() };
  result.holds = {
    dialog: intervalsWhere(result, (s) => s.dialogOpen),
    wallpaper: intervalsWhere(result, (s) => s.wallpaperVisible),
    hidden: intervalsWhere(result, (s) => s.hidden),
    visible: intervalsWhere(result, (s) => s.visibleId !== null),
    queued: intervalsWhere(result, (s) => s.queue.length > 0),
  };
  return result;
}
