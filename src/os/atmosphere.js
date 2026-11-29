// Atmosphere scares, both registered with the existing scare registry, so the
// Scare_Gate decides whether they may fire. No top-level browser references.
// - Wallpaper_Scare: the wallpaper darkens slightly and a text-only Toast appears.
// - Corvin_Message_Toast: a message Toast from n_corvin, without dimming.
// Only one Atmosphere Toast exists at a time.

import { registerScare, fireScare, TYPING_WINDOW_MS } from '../game/scares.js';
import { onCalmModeChange as defaultOnCalmModeChange } from './controls.js';
import { playNotifySound } from '../game/notifySound.js';

export const SCARE_NAME = 'wallpaperToast';
export const TOAST_TEXT = '1 new message from n_corvin';
export const TOAST_TIMEOUT_MS = 8000;
export const RETRY_DELAY_MS = TYPING_WINDOW_MS + 100;

export const CORVIN_SCARE_NAME = 'corvinMessage';
export const CORVIN_SENDER = 'n_corvin';
export const CORVIN_MESSAGE =
  "Hi! I think you have my colleague's old laptop. It has company data on it. I can collect it, no questions.";
export const CORVIN_ANNOUNCEMENT = `${CORVIN_SENDER}: ${CORVIN_MESSAGE}`;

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
  const retryTimers = new Map(); // scare name -> pending retry timer id
  let hideTimer = null;
  let toastEl = null;
  let toastKind = null; // 'wallpaper' | 'corvin' | null

  // Tell the listener the Toast appeared or went away; listener errors are ignored.
  function notifyToastChange(visible) {
    try {
      onToastChange(visible);
    } catch {
      // ignore
    }
  }

  function clearTimers() {
    for (const id of retryTimers.values()) clearTimer(id);
    retryTimers.clear();
    if (hideTimer !== null) clearTimer(hideTimer);
    hideTimer = null;
  }

  // Remove the dimming and the current Toast right away.
  function clearEffect() {
    if (hideTimer !== null) clearTimer(hideTimer);
    hideTimer = null;
    if (dimEl) dimEl.classList.remove('is-dimmed');
    if (toastEl) {
      if (typeof toastEl.remove === 'function') toastEl.remove();
      else if (toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
      toastEl = null;
      toastKind = null;
      notifyToastChange(false);
    }
  }

  // Shared close button for both Toasts.
  function buildCloseButton() {
    const close = doc.createElement('button');
    close.type = 'button';
    close.className = 'toast__close';
    close.setAttribute('aria-label', 'Close notification');
    close.textContent = 'Close';
    close.addEventListener('click', () => clearEffect());
    return close;
  }

  // Wallpaper_Scare_Toast: unchanged DOM.
  function buildWallpaperToast() {
    const toast = doc.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    const text = doc.createElement('span');
    text.className = 'toast__text';
    text.textContent = TOAST_TEXT;
    toast.append(text, buildCloseButton());
    return toast;
  }

  // Corvin_Message_Toast: sender above the message. No role="status", because
  // the single announcement goes through the shared Live_Region.
  function buildCorvinToast() {
    const toast = doc.createElement('div');
    toast.className = 'toast toast--message';
    toast.setAttribute('role', 'group');
    toast.setAttribute('aria-label', `Message from ${CORVIN_SENDER}`);
    const body = doc.createElement('div');
    body.className = 'toast__body';
    const sender = doc.createElement('span');
    sender.className = 'toast__sender';
    sender.textContent = CORVIN_SENDER;
    const text = doc.createElement('span');
    text.className = 'toast__text';
    text.textContent = CORVIN_MESSAGE;
    body.append(sender, text);
    toast.append(body, buildCloseButton());
    return toast;
  }

  // The scare effect. Runs only after the Scare_Gate allowed it.
  function show(kind) {
    if (destroyed || !toastHost) return;
    clearEffect();
    const isWallpaper = kind === 'wallpaper';
    if (isWallpaper && dimEl) dimEl.classList.add('is-dimmed');
    toastEl = isWallpaper ? buildWallpaperToast() : buildCorvinToast();
    toastKind = isWallpaper ? 'wallpaper' : 'corvin';
    notifyToastChange(true);
    toastHost.append(toastEl);
    announce(isWallpaper ? TOAST_TEXT : CORVIN_ANNOUNCEMENT);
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

  registerScare(SCARE_NAME, () => show('wallpaper'));
  registerScare(CORVIN_SCARE_NAME, () => show('corvin'));

  // Fire now. If the gate blocks it, try exactly once more after the typing window.
  function requestScare(name) {
    if (destroyed) return false;
    if (fireScare(name)) return true;
    if (retryTimers.has(name)) return false;
    const id = setTimer(() => {
      retryTimers.delete(name);
      if (destroyed) return;
      fireScare(name); // dropped if still blocked
    }, RETRY_DELAY_MS);
    retryTimers.set(name, id);
    return false;
  }

  const requestWallpaperScare = () => requestScare(SCARE_NAME);
  const requestCorvinMessage = () => requestScare(CORVIN_SCARE_NAME);

  // Clear every timer, the dimming, and the Toast immediately.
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
    // No replay after destroy.
    registerScare(SCARE_NAME, () => {});
    registerScare(CORVIN_SCARE_NAME, () => {});
  }

  // True while either Atmosphere Toast exists (from onToastChange(true) until its removal).
  function isToastVisible() {
    return toastEl !== null;
  }

  // 'wallpaper', 'corvin', or null.
  function visibleToastKind() {
    return toastKind;
  }

  return {
    requestWallpaperScare,
    requestCorvinMessage,
    cancel,
    destroy,
    isToastVisible,
    visibleToastKind,
  };
}
