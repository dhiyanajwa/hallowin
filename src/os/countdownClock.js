// Countdown controller: drives the pure Countdown_Model with a timer and
// shows it in the Taskbar tray. The Countdown is cosmetic: this module has no
// access to Progress, files, or windows. Every injected callback is guarded.

import {
  COUNTDOWN_TICK_MS,
  createCountdown,
  reduceCountdown,
  formatCountdown,
  countdownLabel,
} from '../game/countdown.js';

const START_TEXT = 'A countdown started: 10:00.';
const END_TEXT = 'The countdown stopped at 00:00.';

// Call fn with args, swallowing errors. Returns the result or `fallback`.
function safe(fn, args = [], fallback = undefined) {
  try {
    return typeof fn === 'function' ? fn(...args) : fallback;
  } catch {
    return fallback;
  }
}

// Call taskbar[method](...args) as a method, swallowing errors.
function callTaskbar(taskbar, method, args = []) {
  try {
    if (taskbar && typeof taskbar[method] === 'function') taskbar[method](...args);
  } catch {
    // The display is cosmetic; a broken taskbar never stops the controller.
  }
}

/**
 * Start a Countdown and show it in the Taskbar tray.
 * @returns {{ setDialogOpen(open: boolean): void, stop(): void,
 *   destroy(): void, getState(): object }}
 */
export function createCountdownClock({
  taskbar,
  announce = () => {},
  now = () => Date.now(),
  setTimer = (fn, ms) => globalThis.setInterval(fn, ms),
  clearTimer = (id) => globalThis.clearInterval(id),
  isCalm = () => false,
  onCalmModeChange = () => () => {},
  isHidden = () => false,
  onVisibilityChange = () => () => {},
  dialogOpen = false,
  onEnded = () => {},
} = {}) {
  let stopped = false;
  let timer = null;
  let lastText = null;
  const unsubscribers = [];

  // Current time; Date.now() when the injected clock throws.
  function readNow() {
    try {
      return now();
    } catch {
      return Date.now();
    }
  }

  let state = createCountdown({
    now: readNow(),
    dialog: dialogOpen === true,
    hidden: safe(isHidden, [], false) === true,
    calm: safe(isCalm, [], false) === true,
  });

  // Update the tray only when the MM:SS text changes.
  function render() {
    const text = formatCountdown(state.remainingMs);
    if (text === lastText) return;
    lastText = text;
    callTaskbar(taskbar, 'setCountdown', [text, countdownLabel(state.remainingMs)]);
  }

  function clearTick() {
    if (timer === null) return;
    const id = timer;
    timer = null;
    safe(clearTimer, [id]);
  }

  // Feed one event to the model, re-render, and handle reaching zero.
  function send(event) {
    if (stopped) return;
    const result = reduceCountdown(state, event);
    state = result.state;
    render();
    if (result.ended) {
      clearTick(); // the display stays at "00:00"
      safe(announce, [END_TEXT]);
      safe(onEnded);
    }
  }

  // Subscription callbacks may pass a boolean; otherwise re-read the source.
  function onCalm(on) {
    const value = typeof on === 'boolean' ? on : safe(isCalm, [], false) === true;
    send({ type: 'calm', on: value, now: readNow() });
  }

  function onVisibility(hidden) {
    const value = typeof hidden === 'boolean' ? hidden : safe(isHidden, [], false) === true;
    send({ type: 'hidden', hidden: value, now: readNow() });
  }

  function subscribe(source, handler) {
    const off = safe(source, [handler]);
    if (typeof off === 'function') unsubscribers.push(off);
  }

  // ---- Start ---------------------------------------------------------------
  lastText = formatCountdown(state.remainingMs);
  callTaskbar(taskbar, 'showCountdown', [lastText, countdownLabel(state.remainingMs)]);
  safe(announce, [START_TEXT]);
  subscribe(onCalmModeChange, onCalm);
  subscribe(onVisibilityChange, onVisibility);
  if (!stopped) {
    const id = safe(setTimer, [() => send({ type: 'tick', now: readNow() }), COUNTDOWN_TICK_MS], null);
    timer = id === undefined ? null : id;
  }

  // Pause or resume for a Desktop_Dialog.
  function setDialogOpen(open) {
    send({ type: 'dialog', open: open === true, now: readNow() });
  }

  // Clear the timer, unsubscribe, and remove the display. Idempotent.
  function stop() {
    if (stopped) return;
    stopped = true;
    clearTick();
    while (unsubscribers.length) safe(unsubscribers.pop());
    callTaskbar(taskbar, 'hideCountdown');
  }

  return {
    setDialogOpen,
    stop,
    destroy: stop,
    getState: () => ({ ...state }),
  };
}
