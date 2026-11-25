// Progress_Store: saves and loads game progress in localStorage.
// Pure helpers have no browser references so they import under Node.

export const PROGRESS_VERSION = 1;
export const STORAGE_KEY = 'hallowin.progress';

// Fresh-game progress. Returns a new object each call.
export function defaultProgress(calmMode = false) {
  return {
    version: PROGRESS_VERSION,
    bootSeen: false,
    stickyDismissed: false,
    hintLevel: 0,
    tutorialComplete: false,
    calmMode: calmMode === true,
  };
}

// Calm Mode default when no saved setting exists (Requirement 10.6).
export function computeDefaultCalmMode(prefersReducedMotion) {
  return prefersReducedMotion === true;
}

// Check that a value is a complete, valid progress object.
function isValidProgress(p) {
  return (
    p !== null &&
    typeof p === 'object' &&
    p.version === PROGRESS_VERSION &&
    typeof p.bootSeen === 'boolean' &&
    typeof p.stickyDismissed === 'boolean' &&
    Number.isInteger(p.hintLevel) &&
    p.hintLevel >= 0 &&
    p.hintLevel <= 3 &&
    typeof p.tutorialComplete === 'boolean' &&
    typeof p.calmMode === 'boolean'
  );
}

// Progress object -> JSON string with a fixed key order (stable output).
export function serializeProgress(progress) {
  return JSON.stringify({
    version: progress.version,
    bootSeen: progress.bootSeen,
    stickyDismissed: progress.stickyDismissed,
    hintLevel: progress.hintLevel,
    tutorialComplete: progress.tutorialComplete,
    calmMode: progress.calmMode,
  });
}

// JSON string -> progress object. Never throws; returns defaults on bad data.
export function deserializeProgress(json) {
  try {
    const data = JSON.parse(json);
    if (!isValidProgress(data)) return defaultProgress();
    return {
      version: data.version,
      bootSeen: data.bootSeen,
      stickyDismissed: data.stickyDismissed,
      hintLevel: data.hintLevel,
      tutorialComplete: data.tutorialComplete,
      calmMode: data.calmMode,
    };
  } catch {
    return defaultProgress();
  }
}

// Pure reset: every field back to default except calmMode.
export function resetProgressObject(progress) {
  return defaultProgress(progress && progress.calmMode === true);
}

// Safe access to localStorage (it may be missing or throw).
function getStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

// Reduced-motion preference from the browser, false when unavailable.
function prefersReducedMotion() {
  try {
    return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return false;
  }
}

// Load progress. Falls back to defaults on missing, corrupt, or blocked storage.
export function loadProgress() {
  const fallback = defaultProgress(computeDefaultCalmMode(prefersReducedMotion()));
  try {
    const storage = getStorage();
    if (!storage) return fallback;
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null || raw === undefined) return fallback;
    const parsed = deserializeProgress(raw);
    // Corrupt data was replaced by plain defaults; apply the reduced-motion default.
    let valid = false;
    try {
      valid = isValidProgress(JSON.parse(raw));
    } catch {
      valid = false;
    }
    return valid ? parsed : fallback;
  } catch {
    return fallback;
  }
}

// Save progress. Failures (quota, blocked storage) are ignored.
export function saveProgress(progress) {
  try {
    const storage = getStorage();
    if (!storage) return;
    storage.setItem(STORAGE_KEY, serializeProgress(progress));
  } catch {
    // Ignore save failures; the game keeps running.
  }
}

// Clear progress but keep the Calm Mode setting. Returns the new progress.
export function resetProgress() {
  const current = loadProgress();
  const fresh = resetProgressObject(current);
  try {
    getStorage()?.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
  saveProgress(fresh);
  return fresh;
}
