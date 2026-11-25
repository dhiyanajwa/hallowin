// Placeholder_Desktop (Phase 1 only) and the unlock success transition.
// No top-level browser references, so the module imports under Node.

import { loadProgress, saveProgress } from '../game/progress.js';

export const FADE_MS = 2000;
export const CHIME_VOLUME = 0.15; // soft; the same in Calm Mode
export const CHIME_DURATION_S = 1.2;
// Rising C major triad (C5, E5, G5), original and synthesized in code.
export const CHIME_NOTES = Object.freeze([523.25, 659.25, 783.99]);

// Plays the Success_Chime with the Web Audio API.
// Resolves true if playback started, false if audio is missing or blocked.
// Never rejects, so callers can ignore failures.
export async function playSuccessChime({
  AudioContextCtor = globalThis.AudioContext || globalThis.webkitAudioContext,
} = {}) {
  try {
    if (!AudioContextCtor) return false;
    const ctx = new AudioContextCtor();
    if (ctx.state === 'suspended' && ctx.resume) await ctx.resume();
    if (ctx.state && ctx.state !== 'running') {
      if (ctx.close) ctx.close().catch(() => {});
      return false;
    }
    const start = ctx.currentTime;
    CHIME_NOTES.forEach((freq, i) => {
      const t0 = start + i * 0.18;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(CHIME_VOLUME, t0 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + CHIME_DURATION_S);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + CHIME_DURATION_S + 0.05);
    });
    const total = (CHIME_NOTES.length * 0.18 + CHIME_DURATION_S + 0.2) * 1000;
    setTimeout(() => {
      if (ctx.close) ctx.close().catch(() => {});
    }, total);
    return true;
  } catch {
    return false;
  }
}

// Mounts an empty desktop into `root`: no icons, taskbar, or start menu.
// `controlsHost` is where the shared controls (Calm Mode, Reset) can mount.
// Returns { element, controlsHost, destroy }.
export function mountPlaceholderDesktop(root, { doc = root.ownerDocument } = {}) {
  const screen = doc.createElement('section');
  screen.className = 'placeholder-desktop';
  screen.setAttribute('aria-label', 'Desktop');

  const controlsHost = doc.createElement('div');
  controlsHost.className = 'desktop-controls';
  screen.append(controlsHost);

  root.append(screen);
  return {
    element: screen,
    controlsHost,
    destroy() {
      screen.remove();
    },
  };
}

// Runs the success sequence: starts the chime (failure is ignored), shows the
// Feedback_Message, fades the Lock_Screen out over FADE_MS to reveal the
// Placeholder_Desktop, and saves tutorialComplete once the desktop displays.
// Calm Mode needs no branch: the chime volume is fixed and the fade is a plain
// opacity change with no flicker.
// Returns { desktop, done } where `done` resolves when the fade has finished.
export function runSuccessTransition({
  root,
  lockScreenEl,
  feedbackEl = null,
  message = 'Password accepted. Welcome back, Mira.',
  announce = () => {},
  playChime = playSuccessChime,
  load = loadProgress,
  save = saveProgress,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  doc = root.ownerDocument,
}) {
  if (feedbackEl) feedbackEl.textContent = message;
  announce(message);

  // Chime and fade start together; a blocked or failing chime never stops the fade.
  Promise.resolve()
    .then(() => playChime())
    .catch(() => false);

  // The desktop sits underneath the lock screen, which fades out on top of it.
  const desktop = mountPlaceholderDesktop(root, { doc });
  if (lockScreenEl) {
    root.append(lockScreenEl); // keep the lock screen above the desktop
    lockScreenEl.style.transition = `opacity ${FADE_MS}ms linear`;
    lockScreenEl.style.pointerEvents = 'none';
    lockScreenEl.setAttribute('aria-hidden', 'true');
    // Force the starting opacity to apply before the change so the fade runs.
    void lockScreenEl.offsetWidth;
    lockScreenEl.style.opacity = '0';
  }

  // The desktop is displayed now, so record completion.
  try {
    save({ ...load(), tutorialComplete: true });
  } catch {
    // Persistence failures are ignored.
  }

  const done = new Promise((resolve) => {
    setTimer(() => {
      if (lockScreenEl) lockScreenEl.remove();
      resolve();
    }, FADE_MS);
  });

  return { desktop, done };
}
