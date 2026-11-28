// Quest_Notifier: renders one Quest_Toast at a time in the Toast_Host.
// A thin DOM shell around the pure Quest_Engine: every input becomes one
// notify(event) call, which runs step(), updates the DOM, saves shownQuestIds
// and reschedules a single wake timer at nextWakeAt() (same loop as tests/questSim.js).
// Help, not a scare: it reads isTyping() only and never canFire()/fireScare (R5.10).
// No top-level browser references; everything is injectable for tests (R10.4).

import {
  createQuestState,
  reduce,
  step,
  nextWakeAt,
  TOAST_VISIBLE_MS,
} from '../game/questEngine.js';
import { getQuest } from '../game/quests.js';
import {
  loadProgress as defaultLoad,
  saveProgress as defaultSave,
  updateProgress,
} from '../game/progress.js';
import { getSharedLiveRegion } from '../game/liveRegion.js';

const TICK = Object.freeze({ type: 'tick' });
const TOAST_CLOSED = Object.freeze({ type: 'toastClosed' });
const ACTIVITY = Object.freeze({ type: 'activity' });

// Player_Activity listeners run in the capture phase so no handler can stop them.
const CAPTURE = { capture: true };
const CAPTURE_PASSIVE = { capture: true, passive: true };

export function installQuestNotifier({
  toastHost,
  doc = globalThis.document,
  announce = (text) => getSharedLiveRegion(doc).announce(text),
  isTyping = () => false,
  loadProgress = defaultLoad,
  saveProgress = defaultSave,
  getProgress = loadProgress,
  openApp = () => {},
  openFile = () => {},
  focusFallback = () => {},
  isWallpaperToastVisible = () => false,
  now = () => Date.now(),
  setTimer = (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimer = (id) => globalThis.clearTimeout(id),
} = {}) {
  let destroyed = false;
  let state = null;
  let wakeTimer = null;
  let toastEl = null; // the rendered Quest_Toast, or null
  let dismissTimer = null; // auto-dismiss timer of the visible toast (R4.5)
  let lastFocus = null; // last focused element outside the toast (focus return, R7.10)

  // --- safe reads of injected functions ---

  function readNow() {
    try {
      const t = now();
      return typeof t === 'number' && Number.isFinite(t) ? t : Date.now();
    } catch {
      return Date.now();
    }
  }

  // A throwing isTyping counts as typing, so a broken gate never lets a toast interrupt.
  function readTyping() {
    try {
      return !!isTyping();
    } catch {
      return true;
    }
  }

  function readProgress() {
    try {
      return getProgress();
    } catch {
      return undefined;
    }
  }

  // ctx for one step. `forceTyping` is used by keydown activity (see onKeydown).
  function ctx(forceTyping = false) {
    return { now: readNow(), progress: readProgress(), typing: forceTyping || readTyping() };
  }

  // --- DOM ---

  // Builds the Quest_Toast. Text only via textContent (R1.6, R8.5). Not a live
  // region: no role="status" and no aria-live (R8.2). Reuses .toast styling (R4.7).
  function buildToast(def) {
    const toast = doc.createElement('div');
    toast.className = 'toast quest-toast';
    toast.setAttribute('role', 'group');
    toast.setAttribute('aria-label', 'Quest notification');
    toast.dataset.questId = def.id;
    toast.dataset.kind = def.kind;

    const body = doc.createElement('button');
    body.type = 'button';
    body.className = 'quest-toast__body';
    const title = doc.createElement('span');
    title.className = 'quest-toast__title';
    title.textContent = def.title;
    const text = doc.createElement('span');
    text.className = 'quest-toast__text';
    text.textContent = def.text;
    body.append(title, text); // accessible name = title + text (R7.6)

    const close = doc.createElement('button');
    close.type = 'button';
    close.className = 'toast__close';
    close.setAttribute('aria-label', 'Close quest notification');
    close.textContent = 'Close';

    toast.append(body, close);
    bindActivation(toast, body, close, def.action);
    bindDismissPause(toast);
    return toast;
  }

  // Body click / Enter run the action and close (R7.1, R7.2, R7.7); the close
  // button and Escape close only (R7.3, R7.8).
  // Enter: a native <button> turns Enter into a click. The keydown handler calls
  // preventDefault (which cancels that click) and runs the activation itself, and
  // `handled` makes activation run at most once per toast in case a click still
  // arrives. Escape does not stopPropagation: the Start_Menu and Unlock_Dialog
  // Escape handlers cannot see focus inside the toast (focus is trapped in them
  // while open), and main.js must still see the keystroke for the Typing_Window.
  function bindActivation(toast, body, closeBtn, action) {
    let handled = false;
    function finish(withAction) {
      if (handled) return;
      handled = true;
      if (withAction) runAction(action);
      // Idempotent: the action may already have closed this toast (dialogOpened),
      // and a newer toast must never be closed by this one.
      if (toastEl === toast) closeToast();
    }
    body.addEventListener('click', () => finish(true));
    closeBtn.addEventListener('click', () => finish(false));
    toast.addEventListener('keydown', (e) => {
      if (!e) return;
      if (e.key === 'Escape') {
        finish(false);
      } else if (e.key === 'Enter' && e.target === body) {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        finish(true);
      }
    });
  }

  // Runs a Quest_Action through the Desktop (R7.4). Unknown types or targets
  // and throwing callbacks are ignored; the caller closes anyway (R7.5).
  function runAction(action) {
    if (!action || typeof action !== 'object') return;
    try {
      if (action.type === 'openApp' && typeof action.appId === 'string') openApp(action.appId);
      else if (action.type === 'openFile' && typeof action.fileId === 'string') openFile(action.fileId);
    } catch {
      // An unknown target must not break the close.
    }
  }

  // Focus or pointer inside the toast pauses auto-dismiss; once both have left,
  // a full TOAST_VISIBLE_MS timer starts again (R4.6).
  function bindDismissPause(toast) {
    let focusInside = false;
    let pointerInside = false;
    const current = () => toastEl === toast;
    function resumeIfFree() {
      if (!focusInside && !pointerInside) startDismiss();
    }
    toast.addEventListener('focusin', () => {
      if (!current()) return;
      focusInside = true;
      clearDismiss();
    });
    toast.addEventListener('focusout', (e) => {
      if (!current()) return;
      const next = e && e.relatedTarget;
      if (next && toast.contains(next)) return; // moving between the two buttons
      focusInside = false;
      resumeIfFree();
    });
    toast.addEventListener('pointerenter', () => {
      if (!current()) return;
      pointerInside = true;
      clearDismiss();
    });
    toast.addEventListener('pointerleave', () => {
      if (!current()) return;
      pointerInside = false;
      resumeIfFree();
    });
  }

  function clearDismiss() {
    if (dismissTimer !== null) clearTimer(dismissTimer);
    dismissTimer = null;
  }

  // (Re)starts the 8 s auto-dismiss timer for the visible toast (R4.5).
  function startDismiss() {
    clearDismiss();
    if (destroyed || !toastEl) return;
    const el = toastEl;
    dismissTimer = setTimer(() => {
      dismissTimer = null;
      if (toastEl === el) closeToast();
    }, TOAST_VISIBLE_MS);
  }

  function focusIsInside(el) {
    try {
      const active = doc && doc.activeElement;
      return !!active && typeof el.contains === 'function' && el.contains(active);
    } catch {
      return false;
    }
  }

  // Focus return (R7.10): the recorded outside element if it still exists and
  // takes focus, otherwise the Desktop_Icon grid through focusFallback.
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
    try {
      focusFallback();
    } catch {
      // ignore
    }
  }

  // Removes the toast element at once (no exit animation, R8.6, R8.7) and clears
  // its auto-dismiss timer. Focus that was inside the toast returns outside;
  // an action or dialog that already moved focus is left alone (R7.10).
  function removeToast({ returnFocus = true } = {}) {
    const el = toastEl;
    toastEl = null;
    clearDismiss();
    if (!el) return;
    const hadFocus = returnFocus && focusIsInside(el);
    try {
      if (typeof el.remove === 'function') el.remove();
      else if (el.parentNode) el.parentNode.removeChild(el);
    } catch {
      // ignore
    }
    if (hadFocus) restoreFocus();
  }

  // Renders a new toast without moving focus (R7.9), then announces it once (R8.1).
  function showToast(id) {
    const def = getQuest(id);
    if (!def) return;
    removeToast();
    try {
      toastEl = buildToast(def);
      if (toastHost) toastHost.append(toastEl);
    } catch {
      toastEl = null;
    }
    startDismiss();
    try {
      announce(`${def.title}. ${def.text}`);
    } catch {
      // A failing announcer must not break the loop.
    }
  }

  // Persists Shown_Ids by merging onto the latest stored progress (R4.4, R11.12).
  // The engine state keeps the ids for the session if saving fails (R9.10).
  function saveShownIds() {
    if (destroyed || !state) return;
    updateProgress({ shownQuestIds: state.shownIds }, { load: loadProgress, save: saveProgress });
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
      notify(TICK);
    }, Math.max(0, at - c.now));
  }

  // Runs one engine step and applies its result to the DOM, storage and timers.
  function run(event, forceTyping = false) {
    if (destroyed || !state) return;
    const c = ctx(forceTyping);
    const result = step(state, event, c);
    state = result.state;
    if (result.closedId !== null) removeToast();
    if (result.showId !== null) {
      showToast(result.showId);
      saveShownIds();
    }
    scheduleWake(c);
  }

  function notify(event) {
    run(event);
  }

  // Closes the visible toast through the engine (close button, Escape, body
  // activation, auto-dismiss). The engine's closedId removes the element.
  function closeToast() {
    run(TOAST_CLOSED);
  }

  // --- document listeners ---

  // Keystroke ordering: this capture-phase listener on the document runs before
  // main.js's bubble-phase document listener and the Code_Box handler call
  // gate.noteKeystroke(), so isTyping() can still be false here. A keystroke is
  // typing by definition, so this step treats typing as true (R5.1). That matches
  // tests/questSim.js, which notes the keystroke before the activity step. The
  // engine schedules a recheck at now + TYPING_RECHECK_MS, by which time the
  // gate has seen the keystroke.
  function onKeydown() {
    run(ACTIVITY, true);
  }

  function onPointerOrWheel() {
    run(ACTIVITY);
  }

  function onVisibility() {
    run({ type: 'visibility', hidden: isHidden() });
  }

  // Remembers the last focused element outside the toast for focus return.
  function onFocusIn(event) {
    const target = event && event.target;
    if (!target) return;
    if (toastEl && typeof toastEl.contains === 'function' && toastEl.contains(target)) return;
    lastFocus = target;
  }

  function isHidden() {
    try {
      return !!doc && doc.visibilityState === 'hidden';
    } catch {
      return false;
    }
  }

  const listeners = [
    ['keydown', onKeydown, CAPTURE],
    ['pointerdown', onPointerOrWheel, CAPTURE],
    ['wheel', onPointerOrWheel, CAPTURE_PASSIVE],
    ['visibilitychange', onVisibility, undefined],
    ['focusin', onFocusIn, undefined],
  ];

  function addListeners() {
    if (!doc || typeof doc.addEventListener !== 'function') return;
    for (const [type, fn, options] of listeners) doc.addEventListener(type, fn, options);
  }

  function removeListeners() {
    if (!doc || typeof doc.removeEventListener !== 'function') return;
    for (const [type, fn, options] of listeners) doc.removeEventListener(type, fn, options);
  }

  // --- install ---

  // Reads shownQuestIds once; later saves merge onto fresh loads (R3.5, R9.10).
  function loadShownIds() {
    try {
      const stored = loadProgress();
      return stored && Array.isArray(stored.shownQuestIds) ? stored.shownQuestIds : [];
    } catch {
      return [];
    }
  }

  function readWallpaperVisible() {
    try {
      return !!isWallpaperToastVisible();
    } catch {
      return false;
    }
  }

  // Fresh engine state, plus the holds that are already true at install.
  function install() {
    const c = ctx();
    state = createQuestState({ shownIds: loadShownIds(), now: c.now });
    if (readWallpaperVisible()) state = reduce(state, { type: 'wallpaperShown' }, c);
    if (isHidden()) state = reduce(state, { type: 'visibility', hidden: true }, c);
    addListeners();
    // A reloaded save with an active quest still gets its idle reminder wake.
    scheduleWake(c);
  }

  // Removes the toast, timers and listeners. Calm_Mode is not observed, so a
  // visible toast stays when Calm_Mode turns on (R8.8); only destroy removes it (R4.9).
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (wakeTimer !== null) clearTimer(wakeTimer);
    wakeTimer = null;
    removeListeners();
    // No focus return: the Desktop that owns the focus targets is going away.
    removeToast({ returnFocus: false });
    state = null;
    lastFocus = null;
  }

  function getState() {
    return state;
  }

  install();

  return { notify, destroy, getState };
}
