// Progress_Store: saves and loads game progress in localStorage.
// Pure helpers have no browser references so they import under Node.
// Only import: the quest id list from the pure leaf module quests.js.
// Quest queue, timers and visible toast state are never saved here.

import { QUEST_IDS } from './quests.js';

export const PROGRESS_VERSION = 3;
export const STORAGE_KEY = 'hallowin.progress';

// Known fields in serialized order.
export const PROGRESS_KEYS = Object.freeze([
  'version',
  'bootSeen',
  'stickyDismissed',
  'hintLevel',
  'tutorialComplete',
  'chapter1Complete',
  'chapter1HintLevel',
  'shownQuestIds',
  'calmMode',
]);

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
    shownQuestIds: [],
    calmMode: calmMode === true,
  };
}

// Any value -> catalog ids only, first occurrence kept, order kept. Never throws.
export function normalizeShownIds(list) {
  try {
    if (!Array.isArray(list)) return [];
    const result = [];
    for (let i = 0; i < list.length; i += 1) {
      const id = list[i];
      if (typeof id === 'string' && QUEST_IDS.includes(id) && !result.includes(id)) {
        result.push(id);
      }
    }
    return result;
  } catch {
    return [];
  }
}

// True for an array whose every slot (holes included) holds a string.
function isStringArray(v) {
  if (!Array.isArray(v)) return false;
  for (let i = 0; i < v.length; i += 1) {
    if (typeof v[i] !== 'string') return false;
  }
  return true;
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

// Valid v2 fields (the Phase 2 shape).
function hasValidV2Fields(p) {
  return hasValidV1Fields(p) && isBool(p.chapter1Complete) && isHint(p.chapter1HintLevel);
}

// Builds a v3 object with only known fields, in key order.
function buildV3(p, chapter1Complete, chapter1HintLevel, shownQuestIds) {
  return {
    version: PROGRESS_VERSION,
    bootSeen: p.bootSeen,
    stickyDismissed: p.stickyDismissed,
    hintLevel: p.hintLevel,
    tutorialComplete: p.tutorialComplete,
    chapter1Complete,
    chapter1HintLevel,
    shownQuestIds,
    calmMode: p.calmMode,
  };
}

// Migrate to v3. Returns null when the data is not a valid v1, v2 or v3 save.
function tryMigrate(data) {
  if (!isPlainObject(data)) return null;
  if (data.version === 1 && hasValidV1Fields(data)) {
    return buildV3(data, false, 0, []);
  }
  if (data.version === 2 && hasValidV2Fields(data)) {
    return buildV3(data, data.chapter1Complete, data.chapter1HintLevel, []);
  }
  if (data.version === PROGRESS_VERSION && hasValidV2Fields(data) && isStringArray(data.shownQuestIds)) {
    const ids = normalizeShownIds(data.shownQuestIds);
    return buildV3(data, data.chapter1Complete, data.chapter1HintLevel, ids);
  }
  return null;
}

// Valid v3 progress -> a fresh copy (catalog ids only). Anything else -> defaults.
function validV3OrDefault(stored) {
  if (
    isPlainObject(stored) &&
    stored.version === PROGRESS_VERSION &&
    hasValidV2Fields(stored) &&
    isStringArray(stored.shownQuestIds)
  ) {
    const ids = normalizeShownIds(stored.shownQuestIds);
    return buildV3(stored, stored.chapter1Complete, stored.chapter1HintLevel, ids);
  }
  return defaultProgress();
}

// Merge rules per field (design.md "How saves merge"). `version` is not here.
const FLAG_KEYS = ['bootSeen', 'stickyDismissed', 'tutorialComplete', 'chapter1Complete'];
const LEVEL_KEYS = ['hintLevel', 'chapter1HintLevel'];

// True when `patch` has its own field `key` (prototype keys are ignored).
function hasField(patch, key) {
  return Object.prototype.hasOwnProperty.call(patch, key);
}

// Applies the known, correctly typed patch fields to `base` (a fresh v3 copy).
function applyPatch(base, patch) {
  for (const key of FLAG_KEYS) {
    if (hasField(patch, key) && isBool(patch[key])) base[key] = base[key] || patch[key];
  }
  for (const key of LEVEL_KEYS) {
    if (hasField(patch, key) && isHint(patch[key])) base[key] = Math.max(base[key], patch[key]);
  }
  if (hasField(patch, 'shownQuestIds') && isStringArray(patch.shownQuestIds)) {
    // Ordered union: stored order first, then new ids in patch order.
    base.shownQuestIds = normalizeShownIds([...base.shownQuestIds, ...patch.shownQuestIds]);
  }
  if (hasField(patch, 'calmMode') && isBool(patch.calmMode)) base.calmMode = patch.calmMode;
  return base;
}

// Pure, never throws. Merges a save patch into stored progress without
// reverting newer values: OR for flags, max for hint levels, union for ids,
// replace for calmMode. Unknown keys and wrong types in `patch` are ignored.
// Hint levels must pass the same isHint check as a loaded save (integer 0..3).
export function mergeProgress(stored, patch) {
  let base;
  try {
    base = validV3OrDefault(stored);
  } catch {
    base = defaultProgress();
  }
  if (!isPlainObject(patch)) return base;
  try {
    return applyPatch({ ...base, shownQuestIds: [...base.shownQuestIds] }, patch);
  } catch {
    // A throwing getter in `patch`: keep the stored values.
    return base;
  }
}

// Pure, never throws: valid v1/v2/v3 -> v3, anything else -> defaults.
export function migrateProgress(data) {
  try {
    return tryMigrate(data) ?? defaultProgress();
  } catch {
    return defaultProgress();
  }
}

// Progress object -> JSON string with a fixed key order (stable output).
export function serializeProgress(progress) {
  const out = {};
  for (const key of PROGRESS_KEYS) {
    out[key] = key === 'shownQuestIds' ? normalizeShownIds(progress.shownQuestIds) : progress[key];
  }
  return JSON.stringify(out);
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

// Read the latest stored progress, merge `patch`, save, return the merged object.
// Never throws. Save errors are ignored (R9.10). If `load` throws, nothing is
// saved, so unknown stored data is never overwritten with defaults.
export function updateProgress(patch, { load = loadProgress, save = saveProgress } = {}) {
  let stored;
  try {
    stored = load();
  } catch {
    return mergeProgress(defaultProgress(), patch);
  }
  const merged = mergeProgress(stored, patch);
  try {
    save(merged);
  } catch {
    // Ignore save failures; the caller keeps its in-memory state.
  }
  return merged;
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
