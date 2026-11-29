// Thought_Bubble: shows one Thought at a time at the bottom center of the Desktop.
// A thin DOM shell around the pure Thought_Engine: every input becomes one
// run(event) call, which runs stepThought(), updates the DOM, saves
// shownThoughtIds and reschedules a single wake timer at nextWakeAt().
// Story, not a scare: it reads the injected isTyping() only (R3.18), and page
// visibility only through the injected Visibility_Source (R3.15).
// No top-level browser references; everything is injectable for tests.

import { createThoughtState, stepThought, nextWakeAt } from '../game/thoughtEngine.js';
import { getThought } from '../game/thoughts.js';
import {
  loadProgress as defaultLoad,
  saveProgress as defaultSave,
  updateProgress,
} from '../game/progress.js';
import { getSharedLiveRegion } from '../game/liveRegion.js';

// Length of the Thought_Fade (matches the 300ms animation in styles/thoughts.css).
export const THOUGHT_FADE_MS = 300;

const TICK = Object.freeze({ type: 'tick' });
const DISMISS = Object.freeze({ type: 'dismiss' });
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

// Reduced_Motion from the document's window, false when unavailable.
function defaultReducedMotion(doc) {
  return () => {
    const view = (doc && doc.defaultView) || globalThis;
    return !!(view && typeof view.matchMedia === 'function' &&
      view.matchMedia(REDUCED_MOTION_QUERY).matches);
  };
}

const NO_VISIBILITY = Object.freeze({ isPageHidden: () => false, subscribe: () => () => {} });

export function installThoughtBubble({
  host,
  doc = globalThis.document,
  announce = (text) => getSharedLiveRegion(doc).announce(text),
  isTyping = () => false,
  visibility = NO_VISIBILITY,
  isCalm = () => false,
  prefersReducedMotion = defaultReducedMotion(doc),
  loadProgress = defaultLoad,
  saveProgress = defaultSave,
  getProgress = () => loadProgress(),
  onShownChange = () => {},
  focusFallback = () => {},
  now = () => Date.now(),
  setTimer = (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimer = (id) => globalThis.clearTimeout(id),
} = {}) {
  let destroyed = false;
  let state = null;
  let wakeTimer = null;
  let bubbleEl = null; // the visible Thought_Bubble, or null
  let fadingEl = null; // a closed bubble during its fade-out, or null
  let fadeTimer = null; // removes fadingEl after THOUGHT_FADE_MS
  let lastFocus = null; // last focused element outside the bubble (R4.7)
  let unsubscribe = null; // ends the Visibility_Source subscription

  // --- safe reads of injected functions ---

  function readNow() {
    try {
      const t = now();
      return typeof t === 'number' && Number.isFinite(t) ? t : Date.now();
    } catch {
      return Date.now();
    }
  }

  // A throwing isTyping counts as typing, so a broken gate never lets a Thought interrupt (R3.14).
  function readTyping() {
    try {
      return !!isTyping();
    } catch {
      return true;
    }
  }

  // A throwing or missing isPageHidden counts as visible (R3.17).
  function readHidden() {
    try {
      return !!visibility && typeof visibility.isPageHidden === 'function' &&
        visibility.isPageHidden() === true;
    } catch {
      return false;
    }
  }

  function readProgress() {
    try {
      return getProgress();
    } catch {
      return undefined;
    }
  }

  function readFlag(fn) {
    try {
      return !!fn();
    } catch {
      return false;
    }
  }

  // Thought_Fade only outside Calm_Mode and Reduced_Motion (R4.8, R4.9).
  function fadeAllowed() {
    return !readFlag(isCalm) && !readFlag(prefersReducedMotion);
  }

  // Runs an injected callback; a throw never breaks the loop (R12.9).
  function safely(fn, ...args) {
    try {
      fn(...args);
    } catch {
      // ignore
    }
  }

  // --- DOM ---

  function isInside(el, node) {
    try {
      return !!el && !!node && typeof el.contains === 'function' && el.contains(node);
    } catch {
      return false;
    }
  }

  function focusIsInside(el) {
    return isInside(el, doc && doc.activeElement);
  }

  function detach(el) {
    try {
      if (typeof el.remove === 'function') el.remove();
      else if (el.parentNode) el.parentNode.removeChild(el);
    } catch {
      // ignore
    }
  }

  // Focus return (R4.7): the remembered element if it still exists and takes
  // focus, otherwise the Desktop icon grid through focusFallback.
  function restoreFocus() {
    const target = lastFocus;
    if (target && target.isConnected !== false && typeof target.focus === 'function') {
      try {
        target.focus();
        if (!doc || doc.activeElement === target) return;
      } catch {
        // fall through to the fallback
      }
    }
    safely(focusFallback);
  }

  // Removes the fading element at once and cancels its timer (R3.8).
  function removeFading() {
    if (fadeTimer !== null) clearTimer(fadeTimer);
    fadeTimer = null;
    const el = fadingEl;
    fadingEl = null;
    if (el) detach(el);
  }

  // Sends one engine event from a bubble listener, only while el is current.
  function bindListeners(el) {
    const current = () => !destroyed && bubbleEl === el;
    el.addEventListener('click', () => {
      if (current()) run(DISMISS);
    });
    // Escape is not stopped, so main.js still sees the keystroke (R4.6).
    el.addEventListener('keydown', (e) => {
      if (!current() || !e) return;
      if (e.key === 'Enter') {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        run(DISMISS);
      } else if (e.key === 'Escape') {
        run(DISMISS);
      }
    });
    el.addEventListener('pointerenter', () => {
      if (current()) run({ type: 'pointer', inside: true });
    });
    el.addEventListener('pointerleave', () => {
      if (current()) run({ type: 'pointer', inside: false });
    });
    el.addEventListener('focusin', () => {
      if (current()) run({ type: 'focus', inside: true });
    });
    el.addEventListener('focusout', (e) => {
      if (!current()) return;
      if (isInside(el, e && e.relatedTarget)) return; // focus stays inside the bubble
      run({ type: 'focus', inside: false });
    });
  }

  // Builds the bubble. Text only, via textContent (R4.13, R5.7). Not a live
  // region (R4.12). In the Tab order with the text in its name (R5.8).
  function buildBubble(thought, fade) {
    const el = doc.createElement('div');
    el.className = fade ? 'thought-bubble thought-bubble--fade' : 'thought-bubble';
    el.setAttribute('role', 'note');
    el.setAttribute('tabindex', '0');
    el.tabIndex = 0;
    el.setAttribute('aria-label', `Thought: ${thought.text}`);
    el.dataset.thoughtId = thought.id;
    const text = doc.createElement('p');
    text.className = 'thought-bubble__text';
    text.textContent = thought.text;
    el.append(text);
    bindListeners(el);
    return el;
  }

  // Renders a new bubble without moving focus (R4.1), then announces it once (R4.11).
  function showBubble(id) {
    const thought = getThought(id);
    if (!thought) return;
    removeFading();
    try {
      const el = buildBubble(thought, fadeAllowed());
      bubbleEl = el;
      if (host) host.append(el);
    } catch {
      bubbleEl = null;
    }
    safely(announce, thought.text);
  }

  // Closes the visible bubble. A forced close by a dialog, or a close with the
  // fade off, removes it at once (R3.4, R4.9). Otherwise it stays as a
  // non-interactive fading element for THOUGHT_FADE_MS; the engine already
  // counted the close at this moment (R4.8).
  function closeBubble(reason) {
    const el = bubbleEl;
    bubbleEl = null; // listeners of el now ignore events
    if (!el) return;
    if (focusIsInside(el)) restoreFocus();
    const fades = reason !== 'dialog' && fadeAllowed() &&
      readFlag(() => el.classList.contains('thought-bubble--fade'));
    if (!fades) {
      detach(el);
      return;
    }
    removeFading();
    try {
      el.classList.add('is-leaving');
      el.setAttribute('aria-hidden', 'true');
      el.setAttribute('tabindex', '-1');
      el.tabIndex = -1;
    } catch {
      // ignore
    }
    fadingEl = el;
    fadeTimer = setTimer(() => {
      fadeTimer = null;
      if (destroyed || fadingEl !== el) return;
      fadingEl = null;
      detach(el);
    }, THOUGHT_FADE_MS);
  }

  // --- save ---

  // Merges shownThoughtIds onto the latest stored progress; the patch holds only
  // that field (R2.12, R7.12). A failed save keeps the session list (R12.8).
  function saveShownIds() {
    if (destroyed || !state) return;
    const ids = [...state.shownIds];
    try {
      updateProgress({ shownThoughtIds: ids }, { load: loadProgress, save: saveProgress });
    } catch {
      // ignore
    }
    safely(onShownChange, [...ids]);
  }

  // --- loop ---

  // One wake timer at nextWakeAt; it sends a tick.
  function scheduleWake(c) {
    if (wakeTimer !== null) clearTimer(wakeTimer);
    wakeTimer = null;
    if (destroyed || !state) return;
    const at = nextWakeAt(state, c);
    if (at === null) return;
    wakeTimer = setTimer(() => {
      wakeTimer = null;
      if (destroyed) return;
      run(TICK);
    }, Math.max(0, at - c.now));
  }

  // Runs one engine step and applies its result to the DOM, storage and timers.
  function run(event) {
    if (destroyed || !state) return;
    const c = { now: readNow(), typing: readTyping(), progress: readProgress() };
    const result = stepThought(state, event, c);
    state = result.state;
    if (result.closed) closeBubble(result.closed.reason);
    if (readFlag(() => event.type === 'dialogOpened')) removeFading(); // R3.8
    if (result.showId !== null) showBubble(result.showId);
    if (result.showId !== null || result.recordedIds.length > 0) saveShownIds();
    scheduleWake(c);
  }

  function notify(event) {
    run(event);
  }

  // --- document focus tracking ---

  // Remembers the last focused element outside the bubble for focus return.
  function onFocusIn(event) {
    const target = event && event.target;
    if (!target || isInside(bubbleEl, target) || isInside(fadingEl, target)) return;
    lastFocus = target;
  }

  // --- install ---

  // Reads shownThoughtIds once; the engine cleans them, later saves merge onto fresh loads.
  function loadShownIds() {
    try {
      const stored = loadProgress();
      return stored && Array.isArray(stored.shownThoughtIds) ? stored.shownThoughtIds : [];
    } catch {
      return [];
    }
  }

  // Visibility reports go to the engine at once; non-boolean ones re-read the source (R3.16).
  function onVisibilityReport(hidden) {
    if (destroyed) return;
    run({ type: 'visibility', hidden: typeof hidden === 'boolean' ? hidden : readHidden() });
  }

  function subscribeVisibility() {
    try {
      if (!visibility || typeof visibility.subscribe !== 'function') return;
      const off = visibility.subscribe(onVisibilityReport);
      if (typeof off === 'function') unsubscribe = off;
    } catch {
      unsubscribe = null;
    }
  }

  function install() {
    state = createThoughtState({ shownIds: loadShownIds(), now: readNow() });
    run({ type: 'visibility', hidden: readHidden() });
    subscribeVisibility();
    if (doc && typeof doc.addEventListener === 'function') doc.addEventListener('focusin', onFocusIn);
  }

  // Removes the bubbles, timers, listener and subscription. Saves nothing afterward (R4.14).
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (wakeTimer !== null) clearTimer(wakeTimer);
    wakeTimer = null;
    if (fadeTimer !== null) clearTimer(fadeTimer);
    fadeTimer = null;
    // No focus return: the Desktop that owns the focus targets is going away.
    if (bubbleEl) detach(bubbleEl);
    if (fadingEl) detach(fadingEl);
    bubbleEl = null;
    fadingEl = null;
    if (doc && typeof doc.removeEventListener === 'function') doc.removeEventListener('focusin', onFocusIn);
    const off = unsubscribe;
    unsubscribe = null;
    if (off) safely(off);
    state = null;
    lastFocus = null;
  }

  function getState() {
    return state;
  }

  install();

  return { notify, destroy, getState };
}
