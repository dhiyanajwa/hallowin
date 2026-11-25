// Progress_Store: saves and loads game progress in localStorage.
// Pure helpers have no browser references so they import under Node.

export const PROGRESS_VERSION = 2;
export const STORAGE_KEY = 'hallowin.progress';

// Fresh-game progress. Returns a new object each call.
export function defaultProgress(calmMode = false) {
  return {
    version: PROGRESS_VERSION,
    bootSeen: false,
    stickyDismissed: false,
    hintLevel: 0,
    tutorialComplete: false,
    chapter1Complete: false,
    chapter1HintLevel: 0,
    calmMode: calmMode === true,
  };
}

// Calm Mode default when no saved setting exists (Requirement 10.6).
export function computeDefaultCalmMode(prefersReducedMotion) {
  return prefersReducedMotion === true;
}

const isBool = (v) => typeof v === 'boolean';
const isHint = (v) => Number.isInteger(v) && v >= 0 && v <= 3;

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

// Valid v1 fields (the Phase 1 shape).
function hasValidV1Fields(p) {
  return (
    isBool(p.bootSeen) &&
    isBool(p.stickyDismissed) &&
    isHint(p.hintLevel) &&
    isBool(p.tutorialComplete) &&
    isBool(p.calmMode)
  );
}

// Migrate to v2. Returns null when the data is not a valid v1 or v2 save.
function tryMigrate(data) {
  if (!isPlainObject(data)) return null;
  if (data.version === 1 && hasValidV1Fields(data)) {
    return {
      version: PROGRESS_VERSION,
      bootSeen: data.bootSeen,
      stickyDismissed: data.stickyDismissed,
      hintLevel: data.hintLevel,
      tutorialComplete: data.tutorialComplete,
      chapter1Complete: false,
      chapter1HintLevel: 0,
      calmMode: data.calmMode,
    };
  }
  if (
    data.version === PROGRESS_VERSION &&
    hasValidV1Fields(data) &&
    isBool(data.chapter1Complete) &&
    isHint(data.chapter1HintLevel)
  ) {
    return {
      version: PROGRESS_VERSION,
      bootSeen: data.bootSeen,
      stickyDismissed: data.stickyDismissed,
      hintLevel: data.hintLevel,
      tutorialComplete: data.tutorialComplete,
      chapter1Complete: data.chapter1Complete,
      chapter1HintLevel: data.chapter1HintLevel,
      calmMode: data.calmMode,
    };
  }
  return null;
}

// Pure, never throws: valid v1 -> v2, valid v2 -> v2, anything else -> defaults.
export function migrateProgress(data) {
  try {
    return tryMigrate(data) ?? defaultProgress();
  } catch {
    return defaultProgress();
  }
}

// Progress object -> JSON string with a fixed key order (stable output).
export function serializeProgress(progress) {
  return JSON.stringify({
    version: progress.version,
    bootSeen: progress.bootSeen,
    stickyDismissed: progress.stickyDismissed,
    hintLevel: progress.hintLevel,
    tutorialComplete: progress.tutorialComplete,
    chapter1Complete: progress.chapter1Complete,
    chapter1HintLevel: progress.chapter1HintLevel,
    calmMode: progress.calmMode,
  });
}

// JSON string -> progress object. Never throws; returns defaults on bad data.
export function deserializeProgress(json) {
  try {
    return migrateProgress(JSON.parse(json));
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
    // Corrupt or unknown data gets the reduced-motion Calm default.
    return tryMigrate(JSON.parse(raw)) ?? fallback;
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
