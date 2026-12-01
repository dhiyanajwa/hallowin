// Atmosphere scares, both registered with the existing scare registry, so the
// Scare_Gate decides whether they may fire. No top-level browser references.
// - Wallpaper_Scare: the wallpaper darkens slightly and a text-only Toast appears.
// - Corvin_Message_Toast: a message Toast from n_corvin, without dimming.
// - Corvin_Second_Toast: a second n_corvin message, same styling, also gated.
// - Sign_In_Toast: shown by Ending_B through showSignIn, outside the Scare_Gate.
// - Mira_Toast: shown by Ending_A through showMiraToast, outside the Scare_Gate.
// - Late_Night_Message: an n_corvin message at late-night hours, gated.
// Only one Atmosphere Toast exists at a time.

import { registerScare, fireScare, TYPING_WINDOW_MS } from '../game/scares.js';
import { onCalmModeChange as defaultOnCalmModeChange } from './controls.js';
import { playNotifySound } from '../game/notifySound.js';
import { LATE_NIGHT_MESSAGE } from '../game/fourthWallRules.js';

export const SCARE_NAME = 'wallpaperToast';
export const TOAST_TEXT = '1 new message from n_corvin';
export const TOAST_TIMEOUT_MS = 8000;
export const RETRY_DELAY_MS = TYPING_WINDOW_MS + 100;

export const CORVIN_SCARE_NAME = 'corvinMessage';
export const CORVIN_SENDER = 'n_corvin';
export const CORVIN_MESSAGE =
  "Hi! I think you have my colleague's old laptop. It has company data on it. I can collect it, no questions.";
export const CORVIN_ANNOUNCEMENT = `${CORVIN_SENDER}: ${CORVIN_MESSAGE}`;

// Corvin_Second_Toast (after Chapter 5) and Sign_In_Toast (Ending_B).
export const CORVIN_SECOND_SCARE_NAME = 'corvinSecond';
export const CORVIN_SECOND_MESSAGE = "You're looking for someone who doesn't exist. Turn it off.";
export const CORVIN_SECOND_ANNOUNCEMENT = `${CORVIN_SENDER}: ${CORVIN_SECOND_MESSAGE}`;
export const SIGN_IN_TEXT = 'New sign-in from an unknown device';

// Mira_Toast (Ending_A): a message Toast from mira_hale, outside the Scare_Gate.
export const MIRA_SENDER = 'mira_hale';
export const MIRA_TOAST_MESSAGE = 'See you on the team page.';
export const MIRA_TOAST_ANNOUNCEMENT = `${MIRA_SENDER}: ${MIRA_TOAST_MESSAGE}`;

// Late_Night_Message (Fourth_Wall): an n_corvin Message_Toast, gated like the others.
export const LATE_NIGHT_SCARE_NAME = 'lateNight';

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
  // Called once each time the Late_Night_Message toast mounts.
  onLateNightShown = () => {},
  // True while the page is hidden or the Fourth_Wall_Block holds.
  isLateNightBlocked = () => false,
} = {}) {
  let destroyed = false;
  const retryTimers = new Map(); // scare name -> pending retry timer id
  let hideTimer = null;
  let toastEl = null;
  let toastKind = null; // 'wallpaper' | 'corvin' | 'corvinSecond' | 'signIn' | 'mira' | 'lateNight' | null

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

  // Shared close button for every Toast.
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

  // Message Toast: sender above the message, role="group", named
  // "Message from <sender>". No role="status", because the single
  // announcement goes through the shared Live_Region.
  function buildMessageToast(senderName, message) {
    const toast = doc.createElement('div');
    toast.className = 'toast toast--message';
    toast.setAttribute('role', 'group');
    toast.setAttribute('aria-label', `Message from ${senderName}`);
    const body = doc.createElement('div');
    body.className = 'toast__body';
    const sender = doc.createElement('span');
    sender.className = 'toast__sender';
    sender.textContent = senderName;
    const text = doc.createElement('span');
    text.className = 'toast__text';
    text.textContent = message;
    body.append(sender, text);
    toast.append(body, buildCloseButton());
    return toast;
  }

  // Corvin_Message_Toast. With no argument it builds the same DOM as before.
  function buildCorvinToast(message = CORVIN_MESSAGE) {
    return buildMessageToast(CORVIN_SENDER, message);
  }

  // Sign_In_Toast: text and close button. Announced through the Live_Region.
  function buildSignInToast() {
    const toast = doc.createElement('div');
    toast.className = 'toast toast--signin';
    toast.setAttribute('role', 'group');
    toast.setAttribute('aria-label', 'Sign-in notice');
    const text = doc.createElement('span');
    text.className = 'toast__text';
    text.textContent = SIGN_IN_TEXT;
    toast.append(text, buildCloseButton());
    return toast;
  }

  // Notification sound; failures (no audio, autoplay blocked) are ignored.
  function playSoundSafely() {
    try {
      Promise.resolve(playSound()).catch(() => {});
    } catch {
      // ignore
    }
  }

  // Put a built Toast into the single slot, announce it, and start the 8 second close.
  function mountToast(el, kind, announcement, withSound) {
    toastEl = el;
    toastKind = kind;
    notifyToastChange(true);
    toastHost.append(toastEl);
    announce(announcement);
    if (withSound) playSoundSafely();
    hideTimer = setTimer(() => {
      hideTimer = null;
      clearEffect();
    }, TOAST_TIMEOUT_MS);
  }

  // The scare effect. Runs only after the Scare_Gate allowed it.
  function show(kind) {
    if (destroyed || !toastHost) return;
    clearEffect();
    if (kind === 'wallpaper') {
      if (dimEl) dimEl.classList.add('is-dimmed');
      mountToast(buildWallpaperToast(), 'wallpaper', TOAST_TEXT, true);
    } else if (kind === 'corvinSecond') {
      mountToast(
        buildCorvinToast(CORVIN_SECOND_MESSAGE),
        'corvinSecond',
        CORVIN_SECOND_ANNOUNCEMENT,
        true,
      );
    } else {
      mountToast(buildCorvinToast(), 'corvin', CORVIN_ANNOUNCEMENT, true);
    }
  }

  // True when the Late_Night_Message must drop; a throwing check also drops it.
  function lateNightBlocked() {
    if (typeof isLateNightBlocked !== 'function') return false;
    try {
      return isLateNightBlocked() === true;
    } catch {
      return true;
    }
  }

  // Late_Night_Message effect. Runs only after the Scare_Gate allowed it.
  // Drops (no toast, announcement, sound, or callback) while blocked or while
  // another Toast is visible; otherwise mounts and reports once.
  function showLateNight() {
    if (destroyed || !toastHost) return;
    if (lateNightBlocked() || toastEl !== null) return;
    mountToast(
      buildMessageToast(CORVIN_SENDER, LATE_NIGHT_MESSAGE),
      'lateNight',
      `${CORVIN_SENDER}: ${LATE_NIGHT_MESSAGE}`,
      true,
    );
    try {
      if (typeof onLateNightShown === 'function') onLateNightShown();
    } catch {
      // ignore: the toast stays
    }
  }

  registerScare(SCARE_NAME, () => show('wallpaper'));
  registerScare(CORVIN_SCARE_NAME, () => show('corvin'));
  registerScare(CORVIN_SECOND_SCARE_NAME, () => show('corvinSecond'));
  registerScare(LATE_NIGHT_SCARE_NAME, () => showLateNight());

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
  const requestCorvinSecond = () => requestScare(CORVIN_SECOND_SCARE_NAME);
  const requestLateNightMessage = () => requestScare(LATE_NIGHT_SCARE_NAME);

  // Sign_In_Toast for Ending_B. Part of the chosen ending, so it skips the
  // Scare_Gate and Calm_Mode. The Desktop passes `silent: true` to mute it.
  function showSignIn({ silent = false } = {}) {
    if (destroyed || !toastHost) return false;
    clearEffect();
    mountToast(buildSignInToast(), 'signIn', SIGN_IN_TEXT, !silent);
    return true;
  }

  // Mira_Toast for Ending_A. Story text: no Scare_Gate, shown in Calm_Mode.
  // The Desktop passes `silent: true` for a Reduced_Ending or when Calm_Mode is on.
  function showMiraToast({ silent = false } = {}) {
    if (destroyed || !toastHost) return false;
    clearEffect();
    mountToast(
      buildMessageToast(MIRA_SENDER, MIRA_TOAST_MESSAGE),
      'mira',
      MIRA_TOAST_ANNOUNCEMENT,
      !silent,
    );
    return true;
  }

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
    registerScare(CORVIN_SECOND_SCARE_NAME, () => {});
    registerScare(LATE_NIGHT_SCARE_NAME, () => {});
  }

  // True while any Atmosphere Toast exists (from onToastChange(true) until its removal).
  function isToastVisible() {
    return toastEl !== null;
  }

  // 'wallpaper', 'corvin', 'corvinSecond', 'signIn', 'mira', 'lateNight', or null.
  function visibleToastKind() {
    return toastKind;
  }

  return {
    requestWallpaperScare,
    requestCorvinMessage,
    requestCorvinSecond,
    requestLateNightMessage,
    showSignIn,
    showMiraToast,
    cancel,
    destroy,
    isToastVisible,
    visibleToastKind,
  };
}
