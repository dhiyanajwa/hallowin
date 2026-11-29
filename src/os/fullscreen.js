// Fullscreen_Toggle: one Full Screen button state machine per document.
// Uses the browser Fullscreen API on the document element, standard members
// first and webkit-prefixed members as a fallback.
// Display setting only: it is never saved and never touches game rules.
// No top-level browser references; the document is injected for tests (R8.1, R8.2).

import { getSharedLiveRegion } from '../game/liveRegion.js';

// Constant accessible name; the pressed state tells whether it is on (R3.5).
export const FULLSCREEN_LABEL = 'Full screen';

// Announced once when the browser rejects an enter request (R4.3).
export const FULLSCREEN_UNAVAILABLE_TEXT = 'Full screen is not available here.';

// Reads obj[key] without ever throwing (null obj, primitives, throwing getters).
function safeRead(obj, key) {
  if (obj == null) return undefined;
  try {
    return obj[key];
  } catch {
    return undefined;
  }
}

// Returns the first member of obj, in order, that is a function, else null.
function firstFunction(obj, keys) {
  for (const key of keys) {
    const value = safeRead(obj, key);
    if (typeof value === 'function') return value;
  }
  return null;
}

// The document's current fullscreen element (standard, then webkit), or null.
function getFullscreenElement(doc) {
  const standard = safeRead(doc, 'fullscreenElement');
  if (standard != null) return standard;
  const prefixed = safeRead(doc, 'webkitFullscreenElement');
  return prefixed != null ? prefixed : null;
}

// The request function on the target (standard, then webkit), or null.
function getRequestFunction(target) {
  return firstFunction(target, ['requestFullscreen', 'webkitRequestFullscreen']);
}

// The exit function on the document (standard, then webkit), or null.
function getExitFunction(doc) {
  return firstFunction(doc, ['exitFullscreen', 'webkitExitFullscreen']);
}

// True only when the document reports full screen as enabled.
function isFullscreenEnabled(doc) {
  return (
    safeRead(doc, 'fullscreenEnabled') === true ||
    safeRead(doc, 'webkitFullscreenEnabled') === true
  );
}

// Fullscreen_Support: enabled flag is true AND the document element can request.
// Always returns a boolean and never throws, for any input (R4.1, R4.6).
export function hasFullscreenSupport(doc) {
  if (!isFullscreenEnabled(doc)) return false;
  return getRequestFunction(safeRead(doc, 'documentElement')) !== null;
}

// Default announcer for later steps: the shared Live_Region, errors swallowed.
function defaultAnnounce(doc, text) {
  try {
    getSharedLiveRegion(doc).announce(text);
  } catch {
    // A missing Live_Region must not break the state update.
  }
}

// Document events that report a state change or a failed request.
const CHANGE_EVENTS = ['fullscreenchange', 'webkitfullscreenchange'];
const ERROR_EVENTS = ['fullscreenerror', 'webkitfullscreenerror'];

// Visible button text for a Fullscreen_State (R3.4).
function buttonText(on) {
  return on ? 'Full screen: On' : 'Full screen: Off';
}

// Adds or removes one handler for several event names on the document.
function listenAll(doc, types, handler, add) {
  const method = safeRead(doc, add ? 'addEventListener' : 'removeEventListener');
  if (typeof method !== 'function') return;
  for (const type of types) {
    try {
      method.call(doc, type, handler);
    } catch {
      // A broken document must not break the toggle.
    }
  }
}

// Creates a Fullscreen_Toggle bound to one document.
// Document listeners are attached only while at least one button is mounted
// on a supported document; an unsupported document gets none (R4.1).
export function createFullscreenToggle({
  doc = globalThis.document,
  target = safeRead(doc, 'documentElement'),
  announce,
} = {}) {
  const say = typeof announce === 'function' ? announce : (text) => defaultAnnounce(doc, text);
  const clickHandlers = new Map(); // mounted button -> its click listener
  let listening = false;

  // Request bookkeeping. Every activation that calls the API gets a new token;
  // only the latest request (token === requestToken) can change this state.
  let requestToken = 0; // token of the latest request (0 = none yet)
  let requestKind = null; // 'enter' | 'exit' for the latest request
  let pending = false; // a Pending_Request is in flight (R2.3)
  // True while the latest request's outcome is still unknown. It stays true
  // after a promise-less call ends the Pending_Request, so a later
  // fullscreenerror for that request still announces once (R4.3, R4.5).
  let outcomeOpen = false;

  // Fullscreen_Support for this toggle's document and target.
  function isSupported() {
    return isFullscreenEnabled(doc) && getRequestFunction(target) !== null;
  }

  // Fullscreen_State, read live from the document.
  function isFullscreen() {
    return getFullscreenElement(doc) !== null;
  }

  // Writes the current state onto one button. Never moves focus,
  // never touches aria-label or hidden (R3.3, R3.5, R5.3).
  function renderButton(button) {
    const on = isFullscreen();
    button.setAttribute('aria-pressed', String(on));
    button.textContent = buttonText(on);
  }

  // Writes the current state onto every mounted button (R3.1).
  function render() {
    for (const button of clickHandlers.keys()) renderButton(button);
  }

  // Announces through `say`, ignoring announcer errors (R4.3).
  function notify(text) {
    try {
      say(text);
    } catch {
      // The state update must still happen.
    }
  }

  // Ends the Pending_Request if `token` is still the latest request (R3.6).
  function endPending(token) {
    if (token === requestToken) pending = false;
  }

  // The latest request failed (rejected promise or fullscreenerror).
  // A failed enter request announces once, however many failure signals
  // arrive for it; a failed exit request only re-renders (R4.3, R4.4).
  function failRequest(token) {
    if (token !== requestToken) return; // superseded: ignore
    if (outcomeOpen && requestKind === 'enter') notify(FULLSCREEN_UNAVAILABLE_TEXT);
    outcomeOpen = false;
    endPending(token);
    render();
  }

  // The latest request's promise resolved. The shown state still comes from
  // the fullscreen element, never from the promise result.
  function onResolved(token) {
    if (token !== requestToken) return; // superseded: ignore
    outcomeOpen = false;
    endPending(token);
    render();
  }

  // Browser reported a state change (also Esc or browser controls, R3.1, R3.2).
  // The change settles the latest request.
  function onChange() {
    outcomeOpen = false;
    endPending(requestToken);
    render();
  }

  // Browser reported a failed request; it belongs to the latest request.
  function onError() {
    failRequest(requestToken);
  }

  // Runs synchronously inside the click handler, so the browser sees a user
  // gesture (R2.4). Ignored while a Pending_Request exists (R2.3).
  function activate() {
    if (pending) return;
    const exiting = isFullscreen();
    const fn = exiting ? getExitFunction(doc) : getRequestFunction(target);
    if (!fn) return;
    const token = ++requestToken;
    requestKind = exiting ? 'exit' : 'enter';
    pending = true;
    outcomeOpen = true;
    let result;
    try {
      result = fn.call(exiting ? doc : target); // R2.1, R2.2
    } catch {
      // A throwing call ends the request at once, with no announcement (R4.5).
      outcomeOpen = false;
      endPending(token);
      render();
      return;
    }
    const then = safeRead(result, 'then');
    if (typeof then !== 'function') {
      // No promise (older webkit): end the Pending_Request now. The change or
      // error event, if it comes, still settles the outcome (R4.5).
      endPending(token);
      return;
    }
    try {
      then.call(result, () => onResolved(token), () => failRequest(token));
    } catch {
      endPending(token);
    }
  }

  // Attaches or detaches the document listeners to match the mounted set.
  function syncListeners() {
    const want = clickHandlers.size > 0 && (listening || isSupported());
    if (want === listening) return;
    listenAll(doc, CHANGE_EVENTS, onChange, want);
    listenAll(doc, ERROR_EVENTS, onError, want);
    listening = want;
  }

  // Builds and mounts a new Fullscreen_Button. No request is made here (R7.4).
  function createButton({ className = 'fullscreen-toggle', doc: buttonDoc } = {}) {
    const button = (buttonDoc || doc).createElement('button');
    button.type = 'button';
    button.className = className;
    button.setAttribute('aria-label', FULLSCREEN_LABEL);
    const onClick = () => activate();
    button.addEventListener('click', onClick);
    clickHandlers.set(button, onClick);
    renderButton(button);
    if (!isSupported()) button.hidden = true;
    syncListeners();
    return button;
  }

  // Stops updating a button and drops its click listener. The caller removes
  // the element from the page. Unknown buttons are a no-op (R1.5).
  function releaseButton(button) {
    const onClick = clickHandlers.get(button);
    if (!onClick) return;
    clickHandlers.delete(button);
    try {
      button.removeEventListener('click', onClick);
    } catch {
      // Ignore a broken element; it is no longer tracked.
    }
    syncListeners();
  }

  // Mounted buttons, for tests.
  function getButtons() {
    return [...clickHandlers.keys()];
  }

  // Releases every button and every document listener.
  function destroy() {
    for (const button of getButtons()) releaseButton(button);
  }

  return { createButton, releaseButton, isSupported, isFullscreen, getButtons, destroy };
}

// One shared toggle per document, so every button on a page stays in sync.
const sharedToggles = new WeakMap();

// Returns the shared toggle for `doc`, creating it on first use.
export function getSharedFullscreenToggle(doc = globalThis.document) {
  const canCache = (typeof doc === 'object' && doc !== null) || typeof doc === 'function';
  if (!canCache) return createFullscreenToggle({ doc });
  let toggle = sharedToggles.get(doc);
  if (!toggle) {
    toggle = createFullscreenToggle({ doc });
    sharedToggles.set(doc, toggle);
  }
  return toggle;
}
