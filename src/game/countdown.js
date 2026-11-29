// Pure Countdown_Model. No imports, no DOM, no storage, no timers, no clock.
// Time always comes in as `now` with each call. The Countdown is cosmetic:
// it only tracks remaining time and never touches Progress, files, or windows.

export const COUNTDOWN_MS = 600_000; // 10:00
export const COUNTDOWN_TICK_MS = 250; // controller update period (at least once per second)

const FLAG_FOR = Object.freeze({
  dialog: ['dialog', 'open'],
  hidden: ['hidden', 'hidden'],
  calm: ['calm', 'on'],
  reducedMotion: ['reducedMotion', 'on'],
});

const isBool = (v) => v === true || v === false;
const isTime = (v) => typeof v === 'number' && Number.isFinite(v);

// Clamp a starting duration to 0..COUNTDOWN_MS; bad values use the full 10:00.
function startMs(durationMs) {
  if (!isTime(durationMs) || durationMs < 0) return COUNTDOWN_MS;
  return Math.min(durationMs, COUNTDOWN_MS);
}

/**
 * Create a fresh Countdown state.
 * `lastAt` is null when `now` is not a finite number; the first valid time
 * then becomes the reference without counting any elapsed time.
 * @returns {{remainingMs: number, lastAt: number|null, dialog: boolean,
 *   hidden: boolean, calm: boolean, reducedMotion: boolean, endReported: boolean}}
 */
export function createCountdown({
  now,
  dialog = false,
  hidden = false,
  calm = false,
  reducedMotion = false,
  durationMs = COUNTDOWN_MS,
} = {}) {
  return {
    remainingMs: startMs(durationMs),
    lastAt: isTime(now) ? now : null,
    dialog: dialog === true,
    hidden: hidden === true,
    calm: calm === true,
    reducedMotion: reducedMotion === true,
    endReported: false,
  };
}

// True when every field has the shape createCountdown produces.
function isValidState(s) {
  return (
    s !== null &&
    typeof s === 'object' &&
    isTime(s.remainingMs) &&
    s.remainingMs >= 0 &&
    s.remainingMs <= COUNTDOWN_MS &&
    (s.lastAt === null || isTime(s.lastAt)) &&
    isBool(s.dialog) &&
    isBool(s.hidden) &&
    isBool(s.calm) &&
    isBool(s.reducedMotion) &&
    isBool(s.endReported)
  );
}

/**
 * True when the remaining time may decrease: no dialog, page visible,
 * Calm_Mode off, and time left. Reduced_Motion does not matter.
 */
export function isCountdownRunning(state) {
  try {
    return (
      isValidState(state) &&
      !state.dialog &&
      !state.hidden &&
      !state.calm &&
      state.remainingMs > 0
    );
  } catch {
    return false;
  }
}

// Step 1: count elapsed time with the flags held before the event.
// Non-finite or backward `now` counts as zero elapsed time.
function settle(state, now) {
  if (!isTime(now)) return { ...state };
  if (state.lastAt === null) return { ...state, lastAt: now };
  const elapsed = now > state.lastAt ? now - state.lastAt : 0;
  const remainingMs = isCountdownRunning(state)
    ? Math.max(0, state.remainingMs - elapsed)
    : state.remainingMs;
  return { ...state, remainingMs, lastAt: Math.max(state.lastAt, now) };
}

// Read the flag change an event asks for, or null when the event is malformed.
function readEvent(event) {
  if (event === null || typeof event !== 'object') return null;
  if (event.type === 'tick') return { key: null };
  if (!Object.prototype.hasOwnProperty.call(FLAG_FOR, event.type)) return null;
  const [key, field] = FLAG_FOR[event.type];
  const value = event[field];
  return isBool(value) ? { key, value } : null;
}

/**
 * Apply one event. Settles elapsed time first, then sets the event's flag.
 * `ended` is true exactly once: on the call where remainingMs reaches 0.
 * Malformed state or events return the input state with ended false.
 * @returns {{state: object, ended: boolean}}
 */
export function reduceCountdown(state, event) {
  try {
    if (!isValidState(state)) return { state, ended: false };
    const change = readEvent(event);
    if (change === null) return { state, ended: false };

    const next = settle(state, event.now);
    if (change.key !== null) next[change.key] = change.value;

    const ended = state.remainingMs > 0 && next.remainingMs === 0 && !state.endReported;
    if (ended) next.endReported = true;
    return { state: next, ended };
  } catch {
    return { state, ended: false };
  }
}

/**
 * "MM:SS" text, seconds rounded up, clamped to "00:00".."10:00".
 * Non-numbers and NaN show "00:00".
 */
export function formatCountdown(ms) {
  const maxSec = COUNTDOWN_MS / 1000;
  let sec = typeof ms === 'number' && !Number.isNaN(ms) ? Math.ceil(ms / 1000) : 0;
  sec = Math.min(maxSec, Math.max(0, sec));
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

// Accessible name for the Countdown_Display, e.g. "Countdown: 09:59 left".
export function countdownLabel(ms) {
  return `Countdown: ${formatCountdown(ms)} left`;
}
