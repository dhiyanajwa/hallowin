// The unlock success transition.
// No top-level browser references, so the module imports under Node.

import { loadProgress, saveProgress } from '../game/progress.js';
import { playSuccessChime } from '../game/chime.js';

export const FADE_MS = 2000;

// Runs the success sequence: starts the chime (failure is ignored), shows the
// Feedback_Message, fades the Lock_Screen out over FADE_MS to reveal the
// desktop made by `mountDesktop(root)`, and saves tutorialComplete once the
// desktop displays. It then calls `desktop.markTutorialComplete()` (when the
// Desktop has it) so the session copy matches, even if the save threw.
// Calm Mode needs no branch: the chime volume is fixed and the fade is a plain
// opacity change with no flicker.
// Returns { desktop, done } where `done` resolves when the fade has finished.
export function runSuccessTransition({
  root,
  lockScreenEl,
  mountDesktop,
  feedbackEl = null,
  message = 'Password accepted. Welcome back, Mira.',
  announce = () => {},
  playChime = playSuccessChime,
  load = loadProgress,
  save = saveProgress,
  setTimer = (fn, ms) => setTimeout(fn, ms),
}) {
  if (feedbackEl) feedbackEl.textContent = message;
  announce(message);

  // Chime and fade start together; a blocked or failing chime never stops the fade.
  Promise.resolve()
    .then(() => playChime())
    .catch(() => false);

  // The desktop sits underneath the lock screen, which fades out on top of it.
  const desktop = mountDesktop(root);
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

  // The Desktop mounted before the save, so tell its session copy too.
  // Runs even when the save threw. A missing or throwing method changes nothing.
  try {
    if (desktop && typeof desktop.markTutorialComplete === 'function') {
      desktop.markTutorialComplete();
    }
  } catch {
    // Session update failures are ignored; the fade and timer go on.
  }

  const done = new Promise((resolve) => {
    setTimer(() => {
      if (lockScreenEl) lockScreenEl.remove();
      resolve();
    }, FADE_MS);
  });

  return { desktop, done };
}
