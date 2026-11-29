// Pure Quest_Engine: turns progress and game events into a queue of due notifications.
// No DOM, no storage, no timers. Time comes in as ctx.now. Never throws, never mutates input.

import { QUEST_CATALOG, getQuest, RELEVANCE } from "./quests.js";

export const IDLE_PERIOD_MS = 60_000;
export const TOAST_VISIBLE_MS = 8_000; // used by the notifier
export const NEXT_TOAST_GAP_MS = 300; // after a close (R4.3: within 500)
export const WALLPAPER_GAP_MS = 1_000; // after the Wallpaper_Scare_Toast closes (R5.6: 900..1500)
export const WALLPAPER_GAP_MIN_MS = 900; // R5.7 floor, used by tests
export const WALLPAPER_GAP_MAX_MS = 1_500;
export const TYPING_RECHECK_MS = 250; // re-poll isTyping() while it is the only hold

// --- small helpers ---

function finiteOr(value, fallback) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

// Reads ctx.now, ctx.progress and ctx.typing safely. Typing comes from the gate's
// isTyping() through ctx, never from canFire(), so Calm_Mode has no effect (R5.10).
function readCtx(ctx) {
  try {
    const now = finiteOr(ctx && ctx.now, 0);
    const progress = ctx ? ctx.progress : undefined;
    const typing = !!(ctx && ctx.typing);
    return { now, progress, typing };
  } catch {
    return { now: 0, progress: undefined, typing: false };
  }
}

// Catalog ids only, first occurrence kept, order kept.
function cleanIds(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const id of list) {
    if (getQuest(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

// True when the value has the array fields every reducer step relies on.
function isState(state) {
  return (
    state !== null &&
    typeof state === "object" &&
    Array.isArray(state.shownIds) &&
    Array.isArray(state.queue)
  );
}

// Returns state itself when no field changes, otherwise a new object.
function patch(state, changes) {
  for (const key of Object.keys(changes)) {
    if (!Object.is(state[key], changes[key])) return { ...state, ...changes };
  }
  return state;
}

// --- state ---

// Fresh engine state. Only shownIds comes from the save (R3.5).
export function createQuestState({ shownIds = [], now = 0 } = {}) {
  return {
    shownIds: cleanIds(shownIds),
    queue: [],
    visibleId: null,
    dialogOpen: false,
    wallpaperVisible: false,
    wallpaperClosedAt: -Infinity,
    hidden: false,
    lastCloseAt: -Infinity,
    idleSince: finiteOr(now, 0), // start of the idle count; null while syncIdle pauses it
  };
}

// True when the def's Relevance_Condition holds. No relevance means always relevant.
export function isRelevant(def, progress) {
  try {
    if (!def || typeof def !== "object") return false;
    const name = def.relevance;
    if (name === undefined) return true;
    if (typeof name !== "string" || !Object.prototype.hasOwnProperty.call(RELEVANCE, name)) {
      return false;
    }
    return RELEVANCE[name](progress) === true;
  } catch {
    return false;
  }
}

// Active_Quest: the last shown `quest` id, only while its relevance still holds.
export function activeQuestId(state, progress) {
  try {
    if (!isState(state)) return null;
    for (let i = state.shownIds.length - 1; i >= 0; i -= 1) {
      const def = getQuest(state.shownIds[i]);
      if (def && def.kind === "quest") return isRelevant(def, progress) ? def.id : null;
    }
    return null;
  } catch {
    return null;
  }
}

// --- enqueue rules (R3.1, R3.2) ---

// True when def may be appended to the queue right now.
function canEnqueue(state, def, progress) {
  return (
    !!def &&
    getQuest(def.id) === def &&
    !state.shownIds.includes(def.id) &&
    !state.queue.includes(def.id) &&
    state.visibleId !== def.id &&
    isRelevant(def, progress)
  );
}

// Catalog defs that follow `afterId` through an afterNotification trigger.
function followersOf(afterId) {
  return QUEST_CATALOG.filter(
    (def) => def.trigger.type === "afterNotification" && def.trigger.afterId === afterId,
  );
}

// Appends def if allowed, then offers its afterNotification followers right away.
function offer(state, def, progress) {
  if (!canEnqueue(state, def, progress)) return state;
  let next = { ...state, queue: [...state.queue, def.id] };
  for (const follower of followersOf(def.id)) next = offer(next, follower, progress);
  return next;
}

// Offers every def that matches, in catalog order.
function offerAll(state, match, progress) {
  let next = state;
  for (const def of QUEST_CATALOG) {
    if (match(def)) next = offer(next, def, progress);
  }
  return next;
}

function triggerIs(type) {
  return (def) => def.trigger.type === type;
}

// --- event handlers ---

// desktopShown: its own triggers, then the catch-up for afterNotification defs (R2.6).
function onDesktopShown(state, progress) {
  const next = offerAll(state, triggerIs("desktopShown"), progress);
  return offerAll(next, triggerIs("afterNotification"), progress);
}

// appOpened: only defs with the same appId (R3.3).
function onAppOpened(state, event, progress) {
  if (typeof event.appId !== "string") return state;
  const match = (def) => def.trigger.type === "appOpened" && def.trigger.appId === event.appId;
  return offerAll(state, match, progress);
}

// fileOpenedAfterSolve: only defs with the same fileId (R9.8). A non-string fileId matches nothing.
function onFileOpenedAfterSolve(state, event, progress) {
  if (typeof event.fileId !== "string") return state;
  const match = (def) =>
    def.trigger.type === "fileOpenedAfterSolve" && def.trigger.fileId === event.fileId;
  return offerAll(state, match, progress);
}

// Closes a visible toast; its id stays in shownIds (R5.8, R5.9).
function closeVisible(state, now) {
  if (state.visibleId === null) return state;
  return { ...state, visibleId: null, lastCloseAt: now };
}

function onDialogOpened(state, now) {
  return patch(closeVisible(state, now), { dialogOpen: true });
}

function onWallpaperShown(state, now) {
  return patch(closeVisible(state, now), { wallpaperVisible: true });
}

// A close without a visible Wallpaper_Scare_Toast is a no-op. Otherwise a stray
// second close would restart the gap and push the next show past R5.6's 1500 ms.
function onWallpaperClosed(state, now) {
  if (!state.wallpaperVisible) return state;
  return patch(state, { wallpaperVisible: false, wallpaperClosedAt: now });
}

function onVisibility(state, event) {
  if (typeof event.hidden !== "boolean") return state;
  return patch(state, { hidden: event.hidden });
}

// Restarts the idle count (R6.2). syncIdle re-pauses it when a pause state holds.
function onActivity(state, now) {
  return patch(state, { idleSince: now });
}

// --- idle (R6) ---

// True while the idle count must not run (R6.3, R6.4).
function idlePaused(state) {
  return state.dialogOpen || state.visibleId !== null || state.queue.length > 0 || state.hidden;
}

// Pauses the count (null) during a pause state; restarts a full period when none remains (R6.3, R6.5).
function syncIdle(state, now) {
  if (idlePaused(state)) return patch(state, { idleSince: null });
  if (state.idleSince === null) return patch(state, { idleSince: now });
  return state;
}

// The Active_Quest's Idle_Reminder def, only while it may still be enqueued (R6.6, R6.7).
function dueReminder(state, progress) {
  const activeId = activeQuestId(state, progress);
  if (activeId === null) return null;
  const def = QUEST_CATALOG.find((d) => d.kind === "reminder" && d.questId === activeId);
  return def && canEnqueue(state, def, progress) ? def : null;
}

// Tick: enqueues the Idle_Reminder once a full Idle_Period has passed (R6.1).
function onTick(state, now, progress) {
  if (typeof state.idleSince !== "number") return state;
  if (now - state.idleSince < IDLE_PERIOD_MS) return state;
  const def = dueReminder(state, progress);
  return def ? offer(state, def, progress) : state;
}

// Routes one known event to its handler. Returns undefined for unknown types.
function applyEvent(state, event, now, progress) {
  switch (event.type) {
    case "desktopShown":
      return onDesktopShown(state, progress);
    case "appOpened":
      return onAppOpened(state, event, progress);
    case "diaryOpenedAfterSolve":
      return offerAll(state, triggerIs("diaryOpenedAfterSolve"), progress);
    case "fileOpenedAfterSolve":
      return onFileOpenedAfterSolve(state, event, progress);
    case "countdownEnded": // R15.8: only countdownEnded triggers
      return offerAll(state, triggerIs("countdownEnded"), progress);
    case "dialogOpened":
      return onDialogOpened(state, now);
    case "dialogClosed":
      return patch(state, { dialogOpen: false });
    case "wallpaperShown":
      return onWallpaperShown(state, now);
    case "wallpaperClosed":
      return onWallpaperClosed(state, now);
    case "visibility":
      return onVisibility(state, event);
    case "activity":
      return onActivity(state, now);
    case "toastClosed":
      return closeVisible(state, now);
    case "tick":
      return onTick(state, now, progress);
    default:
      return undefined;
  }
}

// Runs after every known event.
function afterEvent(state, now) {
  return syncIdle(state, now);
}

// Pure reducer. ctx = { now, progress }. Unknown or malformed input returns state unchanged (R3.7).
export function reduce(state, event, ctx) {
  try {
    if (!isState(state) || !event || typeof event !== "object") return state;
    const { now, progress } = readCtx(ctx);
    const next = applyEvent(state, event, now, progress);
    if (next === undefined) return state;
    return afterEvent(next, now, progress);
  } catch {
    return state;
  }
}

// --- holds and show decisions ---

// First Hold_Condition that applies, in design order, or null when a toast may start.
// ctx = { now, typing }.
export function holdReason(state, ctx) {
  try {
    if (!isState(state)) return null;
    const { now, typing } = readCtx(ctx);
    if (state.visibleId !== null) return "visible"; // R4.1
    if (state.dialogOpen) return "dialog"; // R5.2
    if (state.wallpaperVisible) return "wallpaper"; // R5.3, R4.8
    if (state.hidden) return "hidden"; // R5.4
    if (typing) return "typing"; // R5.1
    if (now < state.wallpaperClosedAt + WALLPAPER_GAP_MS) return "wallpaperGap"; // R5.6, R5.7
    if (now < state.lastCloseAt + NEXT_TOAST_GAP_MS) return "toastGap"; // R4.3
    return null;
  } catch {
    return null;
  }
}

// True when the head may be shown now; false means drop it (R3.6, R3.5, R3.7).
function isShowable(state, id, progress) {
  const def = getQuest(id);
  return !!def && !state.shownIds.includes(id) && isRelevant(def, progress);
}

// Shows the first relevant queue head, dropping unknown or irrelevant heads on the way.
// ctx = { now, progress, typing }. Returns { state, showId }.
export function takeNext(state, ctx) {
  try {
    if (!isState(state) || holdReason(state, ctx) !== null) return { state, showId: null };
    const { now, progress } = readCtx(ctx);
    const queue = [...state.queue];
    let showId = null;
    while (queue.length > 0 && showId === null) {
      const id = queue.shift();
      if (isShowable(state, id, progress)) showId = id;
    }
    if (showId === null && queue.length === state.queue.length) return { state, showId: null };
    const shownIds = showId === null ? state.shownIds : [...state.shownIds, showId]; // R4.4
    const next = { ...state, queue, visibleId: showId, shownIds };
    return { state: syncIdle(next, now), showId };
  } catch {
    return { state, showId: null };
  }
}

// Earliest time a show or idle decision can change, or null when only events can change it.
export function nextWakeAt(state, ctx) {
  try {
    if (!isState(state)) return null;
    const { now, progress } = readCtx(ctx);
    const times = [];
    if (state.queue.length > 0) {
      const reason = holdReason(state, ctx);
      if (reason === null) times.push(now);
      else if (reason === "typing") times.push(now + TYPING_RECHECK_MS);
      else if (reason === "wallpaperGap") times.push(state.wallpaperClosedAt + WALLPAPER_GAP_MS);
      else if (reason === "toastGap") times.push(state.lastCloseAt + NEXT_TOAST_GAP_MS);
      // visible, dialog, wallpaper, hidden: event-driven, no wake time.
    }
    if (typeof state.idleSince === "number" && dueReminder(state, progress)) {
      times.push(state.idleSince + IDLE_PERIOD_MS);
    }
    const finite = times.filter((t) => Number.isFinite(t));
    return finite.length > 0 ? Math.min(...finite) : null;
  } catch {
    return null;
  }
}

// One notifier step: reduce(event), reduce(tick), takeNext.
// closedId is the toast this step closed (dialog, wallpaper or toastClosed), else null.
export function step(state, event, ctx) {
  try {
    const before = isState(state) ? state.visibleId : null;
    const reduced = reduce(reduce(state, event, ctx), { type: "tick" }, ctx);
    const after = isState(reduced) ? reduced.visibleId : null;
    const closedId = before !== null && after !== before ? before : null;
    const taken = takeNext(reduced, ctx);
    return { state: taken.state, showId: taken.showId, closedId };
  } catch {
    return { state, showId: null, closedId: null };
  }
}
