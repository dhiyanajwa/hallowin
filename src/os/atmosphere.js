// Wallpaper_Scare: the wallpaper darkens slightly and a text-only Toast appears.
// Registered with the existing scare registry, so the Scare_Gate decides
// whether it may fire. No top-level browser references.

import { registerScare, fireScare, TYPING_WINDOW_MS } from '../game/scares.js';
import { onCalmModeChange as defaultOnCalmModeChange } from './controls.js';
import { playNotifySound } from '../game/notifySound.js';

export const SCARE_NAME = 'wallpaperToast';
export const TOAST_TEXT = '1 new message from n_corvin';
export const TOAST_TIMEOUT_MS = 8000;
export const RETRY_DELAY_MS = TYPING_WINDOW_MS + 100;

// `dimEl` is the overlay over the wallpaper, `toastHost` holds the Toast.
// Everything else is injectable so tests can use fake timers and a fake DOM.
export function installAtmosphere({
  dimEl,
  toastHost,
  announce = () => {},
  doc = globalThis.document,
  setTimer = (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimer = (id) => globalThis.clearTimeout(id),
  onCalmModeChange = defaultOnCalmModeChange,
  playSound = playNotifySound,
  onToastChange = () => {},
} = {}) {
  let destroyed = false;
  let retryTimer = null;
  let hideTimer = null;
  let toastEl = null;

  // Tell the listener the Toast appeared or went away; listener errors are ignored.
  function notifyToastChange(visible) {
    try {
      onToastChange(visible);
    } catch {
      // ignore
    }
  }

  function clearTimers() {
    if (retryTimer !== null) clearTimer(retryTimer);
    if (hideTimer !== null) clearTimer(hideTimer);
    retryTimer = null;
    hideTimer = null;
  }

  // Remove the dimming and the Toast right away.
  function clearEffect() {
    if (hideTimer !== null) clearTimer(hideTimer);
    hideTimer = null;
    if (dimEl) dimEl.classList.remove('is-dimmed');
    if (toastEl) {
      if (typeof toastEl.remove === 'function') toastEl.remove();
      else if (toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
      toastEl = null;
      notifyToastChange(false);
    }
  }

  function buildToast() {
    const toast = doc.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    const text = doc.createElement('span');
    text.className = 'toast__text';
    text.textContent = TOAST_TEXT;
    const close = doc.createElement('button');
    close.type = 'button';
    close.className = 'toast__close';
    close.setAttribute('aria-label', 'Close notification');
    close.textContent = 'Close';
    close.addEventListener('click', () => clearEffect());
    toast.append(text, close);
    return toast;
  }

  // The scare effect. Runs only after the Scare_Gate allowed it.
  function show() {
    if (destroyed || !toastHost) return;
    clearEffect();
    if (dimEl) dimEl.classList.add('is-dimmed');
    toastEl = buildToast();
    notifyToastChange(true);
    toastHost.append(toastEl);
    announce(TOAST_TEXT);
    // Notification sound; failures (no audio, autoplay blocked) are ignored.
    try {
      Promise.resolve(playSound()).catch(() => {});
    } catch {
      // ignore
    }
    hideTimer = setTimer(() => {
      hideTimer = null;
      clearEffect();
    }, TOAST_TIMEOUT_MS);
  }

  registerScare(SCARE_NAME, show);

  // Fire now. If the gate blocks it, try exactly once more after the typing window.
  function requestWallpaperScare() {
    if (destroyed) return false;
    if (fireScare(SCARE_NAME)) return true;
    if (retryTimer !== null) return false;
    retryTimer = setTimer(() => {
      retryTimer = null;
      if (destroyed) return;
      fireScare(SCARE_NAME); // dropped if still blocked
    }, RETRY_DELAY_MS);
    return false;
  }

  // Clear timers, dimming, and the Toast immediately.
  function cancel() {
    clearTimers();
    clearEffect();
  }

  const unsubscribe = onCalmModeChange((on) => {
    if (on) cancel();
  });

  function destroy() {
    if (destroyed) return;
    cancel();
    destroyed = true;
    if (typeof unsubscribe === 'function') unsubscribe();
    registerScare(SCARE_NAME, () => {}); // no replay after destroy
  }

  // True while the Wallpaper_Scare_Toast exists (from onToastChange(true) until its removal).
  function isToastVisible() {
    return toastEl !== null;
  }

  return { requestWallpaperScare, cancel, destroy, isToastVisible };
}
