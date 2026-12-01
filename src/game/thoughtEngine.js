// Pure Thought_Engine: turns game events into a queue of Thoughts, one bubble at a time.
// No DOM, no storage, no timers. Time comes in as ctx.now. Never throws, never mutates input.
// Calm_Mode, Reduced_Motion, and toasts are not inputs, so they never hold a Thought (R3.19, R4.10).

import {
  THOUGHT_CATALOG,
  ENDING_THOUGHT_ID,
  getThought,
  followerOf,
  catchUpHolds,
} from "./thoughts.js";

export const THOUGHT_DELAY_MS = 1000; // trigger -> Due_Time (R2.1 to R2.3)
export const THOUGHT_GAP_MS = 1000; // close -> next start, and Follower Due_Time (R2.6, R2.7)
export const THOUGHT_VISIBLE_MS = 7000; // unpaused bubble lifetime (R4.2)
export const THOUGHT_TYPING_RECHECK_MS = 250; // longest gap between isTyping() reads (R2.8, R3.13)

const TICK = Object.freeze({ type: "tick" });

// --- small helpers ---

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

// Reads ctx.now, ctx.typing, and ctx.progress once. Returns null when ctx cannot be
// read or now is not finite, so the caller ignores the call.
function readCtx(ctx) {
  try {
    if (ctx === null || typeof ctx !== "object") return null;
    const now = ctx.now;
    if (!isFiniteNumber(now)) return null;
    return { now, typing: !!ctx.typing, progress: ctx.progress };
  } catch {
    return null;
  }
}

// Catalog ids only, first occurrence kept, order kept.
function cleanIds(list) {
  try {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const id of list) {
      if (getThought(id) && !out.includes(id)) out.push(id);
    }
    return out;
  } catch {
    return [];
  }
}

// True when the value has the fields every reducer step relies on.
function isState(state) {
  return (
    state !== null &&
    typeof state === "object" &&
    Array.isArray(state.shownIds) &&
    Array.isArray(state.queue) &&
    typeof state.visible === "object" // null or { id, startedAt, runFrom }
  );
}

// Returns state itself when no field changes, otherwise a new object.
function patch(state, changes) {
  for (const key of Object.keys(changes)) {
    if (!Object.is(state[key], changes[key])) return { ...state, ...changes };
  }
  return state;
}

function isQueued(state, id) {
  return state.queue.some((entry) => entry && entry.id === id);
}

function visibleId(state) {
  return state.visible ? state.visible.id : null;
}

// True when the id is shown, queued, or visible (R2.5).
function isKnownToState(state, id) {
  return state.shownIds.includes(id) || isQueued(state, id) || visibleId(state) === id;
}

// An ending is known from this session's event or from the session Progress.
function endingKnown(state, progress) {
  if (state.endingSeen === true) return true;
  try {
    if (progress === null || typeof progress !== "object") return false;
    const choice = progress.endingChosen;
    return choice === "A" || choice === "B";
  } catch {
    return false;
  }
}

// --- state ---

// Fresh engine state. Only shownIds comes from the save (R2.13, R7.14).
export function createThoughtState(options) {
  let shownIds = [];
  try {
    if (options !== null && typeof options === "object") shownIds = cleanIds(options.shownIds);
  } catch {
    shownIds = [];
  }
  return {
    shownIds,
    queue: [],
    visible: null,
    pointerInside: false,
    focusInside: false,
    hidden: false,
    dialogOpen: false,
    lastCloseAt: -Infinity,
    lastClose: null,
    endingSeen: false,
  };
}

// --- offer rule (R2.5) and ending rule (R2.14) ---

// Queues id with dueAt, at the back or the front. Ignores unknown, shown, queued,
// or visible ids. While an ending is known, t-choice is recorded instead of queued.
function offer(state, id, dueAt, progress, front = false) {
  if (!getThought(id) || isKnownToState(state, id)) return state;
  if (id === ENDING_THOUGHT_ID && endingKnown(state, progress)) {
    return { ...state, shownIds: [...state.shownIds, id] };
  }
  const entry = { id, dueAt };
  const queue = front ? [entry, ...state.queue] : [...state.queue, entry];
  return { ...state, queue };
}

// Ids of the Trigger_Thoughts that match a trigger test, in catalog order.
function triggerIds(match) {
  return THOUGHT_CATALOG.filter((t) => t.trigger && match(t.trigger)).map((t) => t.id);
}

function offerTriggers(state, match, now, progress) {
  let next = state;
  for (const id of triggerIds(match)) next = offer(next, id, now + THOUGHT_DELAY_MS, progress);
  return next;
}

// --- close rule ---

// Closes the visible Thought. Resets the pause flags and brings its Follower to the
// front with dueAt = close + gap (R2.6, R3.4, R3.5, R3.7). The id stays in shownIds.
function closeVisible(state, now, reason, progress) {
  if (!state.visible) return state;
  const id = state.visible.id;
  const closed = {
    ...state,
    visible: null,
    lastCloseAt: now,
    pointerInside: false,
    focusInside: false,
    lastClose: { id, reason },
  };
  const follower = followerOf(id);
  if (!follower) return closed;
  return offer(closed, follower.id, now + THOUGHT_GAP_MS, progress, true);
}

// --- Bubble_Pause (R4.2 to R4.4, R3.10) ---

// runFrom is null while paused. Resuming starts a new full Thought_Visible_Time.
function syncPause(state, now) {
  const v = state.visible;
  if (!v) return state;
  const paused = state.pointerInside || state.focusInside || state.hidden;
  if (paused && v.runFrom !== null) return { ...state, visible: { ...v, runFrom: null } };
  if (!paused && v.runFrom === null) return { ...state, visible: { ...v, runFrom: now } };
  return state;
}

// --- event handlers ---

// desktopShown: t-desktop, then the catch-up walk in catalog order (R2.1, R8.7, R8.8).
function onDesktopShown(state, now, progress) {
  const dueAt = now + THOUGHT_DELAY_MS;
  let next = offer(state, "t-desktop", dueAt, progress);
  for (const thought of THOUGHT_CATALOG) {
    if (thought.id === "t-desktop" || isKnownToState(next, thought.id)) continue;
    if (!catchUpHolds(thought.id, progress)) continue;
    if (thought.after !== undefined) {
      // A Follower needs a shown Leader; a visible Leader brings it on close instead.
      if (!next.shownIds.includes(thought.after) || visibleId(next) === thought.after) continue;
    }
    next = offer(next, thought.id, dueAt, progress);
  }
  return next;
}

// fileOpenedAfterSolve: only the Thought with the same fileId (R2.3, R2.4).
function onFileOpened(state, event, now, progress) {
  const fileId = event.fileId;
  if (typeof fileId !== "string") return state;
  const match = (trigger) => trigger.type === "fileOpenedAfterSolve" && trigger.fileId === fileId;
  return offerTriggers(state, match, now, progress);
}

// endingChosen: remember it, and record a queued t-choice without a bubble (R2.14).
function onEndingChosen(state) {
  let next = patch(state, { endingSeen: true });
  if (!isQueued(next, ENDING_THOUGHT_ID)) return next;
  const queue = next.queue.filter((entry) => !(entry && entry.id === ENDING_THOUGHT_ID));
  const shownIds = next.shownIds.includes(ENDING_THOUGHT_ID)
    ? next.shownIds
    : [...next.shownIds, ENDING_THOUGHT_ID];
  return { ...next, queue, shownIds };
}

// dialogOpened: close a visible Thought at once, then hold (R3.1, R3.4).
function onDialogOpened(state, now, progress) {
  return patch(closeVisible(state, now, "dialog", progress), { dialogOpen: true });
}

function onVisibility(state, event) {
  if (typeof event.hidden !== "boolean") return state;
  return patch(state, { hidden: event.hidden });
}

// pointer and focus only count while a Thought is visible.
function onInside(state, event, key) {
  if (!state.visible || typeof event.inside !== "boolean") return state;
  return patch(state, { [key]: event.inside });
}

// tick: close with "timeout" once the current run has lasted THOUGHT_VISIBLE_MS (R4.2).
function onTick(state, now, progress) {
  const v = state.visible;
  if (!v || !isFiniteNumber(v.runFrom)) return state;
  if (now < v.runFrom + THOUGHT_VISIBLE_MS) return state;
  return closeVisible(state, now, "timeout", progress);
}

// Routes one known event to its handler. Returns undefined for unknown types.
function applyEvent(state, event, now, progress) {
  switch (event.type) {
    case "desktopShown":
      return onDesktopShown(state, now, progress);
    case "diaryOpenedAfterSolve":
      return offerTriggers(state, (t) => t.type === "diaryOpenedAfterSolve", now, progress);
    // Fourth_Wall hooks: offer the Thought whose trigger type matches the event.
    case "cameBack":
    case "ghostCursorOpened":
      return offerTriggers(state, (t) => t.type === event.type, now, progress);
    case "fileOpenedAfterSolve":
      return onFileOpened(state, event, now, progress);
    case "endingChosen":
      return onEndingChosen(state);
    case "dialogOpened":
      return onDialogOpened(state, now, progress);
    case "dialogClosed":
      return patch(state, { dialogOpen: false });
    case "visibility":
      return onVisibility(state, event);
    case "pointer":
      return onInside(state, event, "pointerInside");
    case "focus":
      return onInside(state, event, "focusInside");
    case "dismiss":
      return closeVisible(state, now, "dismiss", progress);
    case "tick":
      return onTick(state, now, progress);
    default:
      return undefined;
  }
}

// Pure reducer. ctx = { now, typing, progress }. Malformed input returns state unchanged.
export function reduceThought(state, event, ctx) {
  try {
    if (!isState(state) || event === null || typeof event !== "object") return state;
    const read = readCtx(ctx);
    if (read === null) return state;
    const next = applyEvent(state, event, read.now, read.progress);
    if (next === undefined) return state;
    return syncPause(next, read.now);
  } catch {
    return state;
  }
}

// --- holds and start decisions ---

// First Thought_Hold that applies, in design order, or null when the head may start.
// Typing is checked last, so the exact due or gap time is waited for first.
export function holdReason(state, ctx) {
  try {
    if (!isState(state) || state.queue.length === 0) return "empty";
    if (state.visible) return "visible"; // R2.11
    if (state.dialogOpen) return "dialog"; // R3.1
    if (state.hidden) return "hidden"; // R3.3
    const read = readCtx(ctx);
    if (read === null) return "due"; // no usable time: never start early
    const head = state.queue[0];
    const dueAt = head !== null && typeof head === "object" ? head.dueAt : undefined;
    if (read.now < dueAt) return "due"; // R2.7
    if (read.now < state.lastCloseAt + THOUGHT_GAP_MS) return "gap"; // R2.7
    if (read.typing) return "typing"; // R3.2
    return null;
  } catch {
    return "empty";
  }
}

// Starts the first startable head. Unknown or already shown heads are dropped, and a
// t-choice head is recorded instead while an ending is known (R2.12, R2.14).
export function takeNext(state, ctx) {
  try {
    if (holdReason(state, ctx) !== null) return { state, showId: null };
    const { now, progress } = readCtx(ctx);
    const queue = [...state.queue];
    let shownIds = state.shownIds;
    let showId = null;
    while (queue.length > 0 && showId === null) {
      const entry = queue.shift();
      const id = entry !== null && typeof entry === "object" ? entry.id : undefined;
      if (!getThought(id) || shownIds.includes(id)) continue;
      if (id === ENDING_THOUGHT_ID && endingKnown(state, progress)) {
        shownIds = [...shownIds, id];
        continue;
      }
      showId = id;
    }
    if (showId !== null) shownIds = [...shownIds, showId];
    const visible = showId === null ? null : { id: showId, startedAt: now, runFrom: now };
    return { state: { ...state, queue, shownIds, visible }, showId };
  } catch {
    return { state, showId: null };
  }
}

// Earliest time the engine needs a tick, or null when only events can change it.
export function nextWakeAt(state, ctx) {
  try {
    if (!isState(state)) return null;
    const read = readCtx(ctx);
    if (read === null) return null;
    const times = [];
    const v = state.visible;
    if (v && isFiniteNumber(v.runFrom)) times.push(v.runFrom + THOUGHT_VISIBLE_MS); // expiry
    if (state.queue.length > 0 && !v) {
      const reason = holdReason(state, ctx);
      const head = state.queue[0];
      if (reason === null) times.push(read.now);
      else if (reason === "due" || reason === "gap") {
        times.push(Math.max(head ? head.dueAt : NaN, state.lastCloseAt + THOUGHT_GAP_MS));
      } else if (reason === "typing") times.push(read.now + THOUGHT_TYPING_RECHECK_MS);
      // dialog and hidden: event-driven, no wake time (R3.10, R3.12).
    }
    const finite = times.filter(isFiniteNumber);
    return finite.length > 0 ? Math.min(...finite) : null;
  } catch {
    return null;
  }
}

// One shell step: reduceThought(event), reduceThought(tick), takeNext.
// closed is { id, reason } when this step closed the visible Thought. recordedIds are
// ids added to shownIds in this step other than showId (the ending rule).
export function stepThought(state, event, ctx) {
  try {
    if (!isState(state)) return { state, showId: null, closed: null, recordedIds: [] };
    const reduced = reduceThought(reduceThought(state, event, ctx), TICK, ctx);
    const lastClose = reduced.lastClose;
    const closed = lastClose && lastClose !== state.lastClose ? { ...lastClose } : null;
    const taken = takeNext(reduced, ctx);
    const added = taken.state.shownIds.slice(state.shownIds.length);
    const recordedIds = added.filter((id) => id !== taken.showId);
    return { state: taken.state, showId: taken.showId, closed, recordedIds };
  } catch {
    return { state, showId: null, closed: null, recordedIds: [] };
  }
}
