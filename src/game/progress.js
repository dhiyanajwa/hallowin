// Progress_Store: saves and loads game progress in localStorage.
// Pure helpers have no browser references so they import under Node.
// Imports only the pure leaf modules quests.js and thoughts.js.
// Quest and thought queues, timers and visible toast or bubble state are never saved here.
// No Scratchpad code, Run_Result or window state is saved either (R10.13).

import { QUEST_IDS, QUEST_CATALOG, NOTE_QUEST_IDS, RELEVANCE } from './quests.js';
import { THOUGHT_IDS, catchUpIds } from './thoughts.js';

export const PROGRESS_VERSION = 8;
export const STORAGE_KEY = 'hallowin.progress';

// Scare_Ids of the once-only Fourth_Wall scares, in a fixed order (R8.4).
export const SCARE_IDS = Object.freeze(['fileGlitch', 'lateNight', 'ghostCursor']);

// Known fields in serialized order.
export const PROGRESS_KEYS = Object.freeze([
  'version',
  'bootSeen',
  'stickyDismissed',
  'hintLevel',
  'tutorialComplete',
  'chapter1Complete',
  'chapter1HintLevel',
  'chapter2Complete',
  'chapter2HintLevel',
  'chapter3Complete',
  'chapter3HintLevel',
  'chapter4Complete',
  'chapter4HintLevel',
  'chapter5Complete',
  'chapter5HintLevel',
  'chapter6Complete',
  'chapter6HintLevel',
  'endingChosen',
  'shownQuestIds',
  'shownThoughtIds',
  'shownScareIds',
  'lastSeenAt',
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
    chapter2Complete: false,
    chapter2HintLevel: 0,
    chapter3Complete: false,
    chapter3HintLevel: 0,
    chapter4Complete: false,
    chapter4HintLevel: 0,
    chapter5Complete: false,
    chapter5HintLevel: 0,
    chapter6Complete: false,
    chapter6HintLevel: 0,
    endingChosen: null,
    shownQuestIds: [],
    shownThoughtIds: [],
    shownScareIds: [],
    lastSeenAt: null,
    calmMode: calmMode === true,
  };
}

// Any value -> ids from `catalog` only, first occurrence kept, order kept. Never throws.
function normalizeIds(list, catalog) {
  try {
    if (!Array.isArray(list)) return [];
    const result = [];
    for (let i = 0; i < list.length; i += 1) {
      const id = list[i];
      if (typeof id === 'string' && catalog.includes(id) && !result.includes(id)) {
        result.push(id);
      }
    }
    return result;
  } catch {
    return [];
  }
}

// Any value -> quest catalog ids only, first occurrence kept, order kept. Never throws.
export function normalizeShownIds(list) {
  return normalizeIds(list, QUEST_IDS);
}

// Any value -> thought catalog ids only, first occurrence kept, order kept. Never throws (R7.3).
export function normalizeShownThoughtIds(list) {
  return normalizeIds(list, THOUGHT_IDS);
}

// Any value -> Scare_Ids only, first occurrence kept, order kept. Never throws (R8.4).
export function normalizeShownScareIds(list) {
  return normalizeIds(list, SCARE_IDS);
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

// Valid v3 fields (the Phase 3 shape).
function hasValidV3Fields(p) {
  return hasValidV2Fields(p) && isStringArray(p.shownQuestIds);
}

// Valid v4 fields (Chapters 2 and 3 added).
function hasValidV4Fields(p) {
  return (
    hasValidV3Fields(p) &&
    isBool(p.chapter2Complete) &&
    isHint(p.chapter2HintLevel) &&
    isBool(p.chapter3Complete) &&
    isHint(p.chapter3HintLevel)
  );
}

// Valid Ending_Choice: "A", "B", or null (no ending yet).
const isEnding = (v) => v === 'A' || v === 'B' || v === null;

// Valid v5 fields (Chapters 4 to 6 and the ending added).
function hasValidV5Fields(p) {
  return (
    hasValidV4Fields(p) &&
    isBool(p.chapter4Complete) &&
    isHint(p.chapter4HintLevel) &&
    isBool(p.chapter5Complete) &&
    isHint(p.chapter5HintLevel) &&
    isBool(p.chapter6Complete) &&
    isHint(p.chapter6HintLevel) &&
    isEnding(p.endingChosen)
  );
}

// Valid v6 fields (shown thought ids added).
function hasValidV6Fields(p) {
  return hasValidV5Fields(p) && isStringArray(p.shownThoughtIds);
}

// Valid v7 fields: the same rules as v6 (only the version number changed, R10.2).
function hasValidV7Fields(p) {
  return hasValidV6Fields(p);
}

// Valid lastSeenAt: null (never seen) or a finite ms value.
const isSeenAt = (v) => v === null || Number.isFinite(v);

// Valid v8 fields (shown scare ids and lastSeenAt added, R8.5).
function hasValidV8Fields(p) {
  return hasValidV7Fields(p) && isStringArray(p.shownScareIds) && isSeenAt(p.lastSeenAt);
}

// Defaults used when an older save lacks these fields.
const CHAPTER1_DEFAULTS = Object.freeze({ chapter1Complete: false, chapter1HintLevel: 0 });
const CHAPTER2_3_DEFAULTS = Object.freeze({
  chapter2Complete: false,
  chapter2HintLevel: 0,
  chapter3Complete: false,
  chapter3HintLevel: 0,
});
const LATE_DEFAULTS = Object.freeze({
  chapter4Complete: false,
  chapter4HintLevel: 0,
  chapter5Complete: false,
  chapter5HintLevel: 0,
  chapter6Complete: false,
  chapter6HintLevel: 0,
  endingChosen: null,
});

// Fourth_Wall fields for a save that predates version 8 (R8.7, R8.8).
const FOURTH_WALL_DEFAULTS = Object.freeze({ shownScareIds: [], lastSeenAt: null });

// Builds a current-version object with only known fields, in key order.
// `ch1` supplies the Chapter 1 fields, `ch23` the Chapter 2/3 fields,
// `ch456` the Chapter 4/5/6 fields and endingChosen,
// `fw` the cleaned shownScareIds and lastSeenAt (defaults when omitted).
function buildCurrent(
  p,
  ch1,
  ch23,
  ch456,
  shownQuestIds,
  shownThoughtIds,
  fw = FOURTH_WALL_DEFAULTS,
) {
  return {
    version: PROGRESS_VERSION,
    bootSeen: p.bootSeen,
    stickyDismissed: p.stickyDismissed,
    hintLevel: p.hintLevel,
    tutorialComplete: p.tutorialComplete,
    chapter1Complete: ch1.chapter1Complete,
    chapter1HintLevel: ch1.chapter1HintLevel,
    chapter2Complete: ch23.chapter2Complete,
    chapter2HintLevel: ch23.chapter2HintLevel,
    chapter3Complete: ch23.chapter3Complete,
    chapter3HintLevel: ch23.chapter3HintLevel,
    chapter4Complete: ch456.chapter4Complete,
    chapter4HintLevel: ch456.chapter4HintLevel,
    chapter5Complete: ch456.chapter5Complete,
    chapter5HintLevel: ch456.chapter5HintLevel,
    chapter6Complete: ch456.chapter6Complete,
    chapter6HintLevel: ch456.chapter6HintLevel,
    endingChosen: ch456.endingChosen,
    shownQuestIds,
    shownThoughtIds,
    shownScareIds: [...fw.shownScareIds],
    lastSeenAt: fw.lastSeenAt,
    calmMode: p.calmMode,
  };
}

// Valid v1 to v5 save -> v8 with no thought or scare ids yet. Anything else -> null.
function migrateLegacy(data) {
  if (data.version === 1 && hasValidV1Fields(data)) {
    return buildCurrent(data, CHAPTER1_DEFAULTS, CHAPTER2_3_DEFAULTS, LATE_DEFAULTS, [], []);
  }
  if (data.version === 2 && hasValidV2Fields(data)) {
    return buildCurrent(data, data, CHAPTER2_3_DEFAULTS, LATE_DEFAULTS, [], []);
  }
  if (data.version === 3 && hasValidV3Fields(data)) {
    const ids = normalizeShownIds(data.shownQuestIds);
    return buildCurrent(data, data, CHAPTER2_3_DEFAULTS, LATE_DEFAULTS, ids, []);
  }
  if (data.version === 4 && hasValidV4Fields(data)) {
    return buildCurrent(data, data, data, LATE_DEFAULTS, normalizeShownIds(data.shownQuestIds), []);
  }
  if (data.version === 5 && hasValidV5Fields(data)) {
    return buildCurrent(data, data, data, data, normalizeShownIds(data.shownQuestIds), []);
  }
  return null;
}

// Valid v6 or v7 save -> a fresh v8 copy with both id lists cleaned and the
// Fourth_Wall defaults (R7.4, R8.6, R8.7, R10.3).
function copyV7(data) {
  return buildCurrent(
    data,
    data,
    data,
    data,
    normalizeShownIds(data.shownQuestIds),
    normalizeShownThoughtIds(data.shownThoughtIds),
  );
}

// Valid v8 save -> a fresh v8 copy with all three id lists cleaned (R8.6).
function copyV8(data) {
  const fw = {
    shownScareIds: normalizeShownScareIds(data.shownScareIds),
    lastSeenAt: data.lastSeenAt,
  };
  return buildCurrent(
    data,
    data,
    data,
    data,
    normalizeShownIds(data.shownQuestIds),
    normalizeShownThoughtIds(data.shownThoughtIds),
    fw,
  );
}

// Note_Quest ids whose note the migrated progress already unlocks,
// in Quest_Catalog order (Note_Relevance from quests.js, R10.4).
function noteCatchUpIds(progress) {
  const ids = [];
  for (const def of QUEST_CATALOG) {
    if (!NOTE_QUEST_IDS.includes(def.id)) continue;
    const rule = RELEVANCE[def.relevance];
    if (typeof rule === 'function' && rule(progress) === true) ids.push(def.id);
  }
  return ids;
}

// Appends the missing Note_Catch_Up_Ids to shownQuestIds (no duplicates).
function appendNoteCatchUp(progress) {
  const ids = [...progress.shownQuestIds];
  for (const id of noteCatchUpIds(progress)) {
    if (!ids.includes(id)) ids.push(id);
  }
  progress.shownQuestIds = ids;
  return progress;
}

// Migrate to v8. Returns null when the data is not a valid v1 to v8 save.
function tryMigrate(data) {
  if (!isPlainObject(data)) return null;
  // Current save: cleaned copy, no catch-up (R8.6).
  if (data.version === PROGRESS_VERSION && hasValidV8Fields(data)) return copyV8(data);
  // v7 save: cleaned copy plus the Fourth_Wall defaults, no catch-up (R8.7).
  if (data.version === 7 && hasValidV7Fields(data)) return copyV7(data);
  // v6 save: stored thought ids kept (cleaned), no thought catch-up (R10.6).
  if (data.version === 6 && hasValidV6Fields(data)) return appendNoteCatchUp(copyV7(data));
  const built = migrateLegacy(data);
  if (built === null) return null;
  // Older saves get the thoughts they already earned (R7.5, R8.5, R10.5).
  built.shownThoughtIds = catchUpIds(built);
  // Then the notes they already unlocked, so no "New note" flood (R10.4).
  return appendNoteCatchUp(built);
}

// True for a plain object with the current version and valid v8 fields.
// The same test mergeProgress applies. Never throws (a throwing read is false).
export function isCurrentProgress(value) {
  try {
    return isPlainObject(value) && value.version === PROGRESS_VERSION && hasValidV8Fields(value);
  } catch {
    return false;
  }
}

// Valid v8 progress -> a fresh copy (catalog ids only). Anything else -> defaults.
function validCurrentOrDefault(stored) {
  if (isCurrentProgress(stored)) return copyV8(stored);
  return defaultProgress();
}

// Merge rules per field (design.md "How saves merge"). `version` is not here.
const FLAG_KEYS = [
  'bootSeen',
  'stickyDismissed',
  'tutorialComplete',
  'chapter1Complete',
  'chapter2Complete',
  'chapter3Complete',
  'chapter4Complete',
  'chapter5Complete',
  'chapter6Complete',
];
const LEVEL_KEYS = [
  'hintLevel',
  'chapter1HintLevel',
  'chapter2HintLevel',
  'chapter3HintLevel',
  'chapter4HintLevel',
  'chapter5HintLevel',
  'chapter6HintLevel',
];

// Ending_Rank: null < "B" < "A". A save never moves to a lower rank.
const ENDING_RANK = Object.freeze({ B: 1, A: 2 });
function endingRank(v) {
  return v === 'A' || v === 'B' ? ENDING_RANK[v] : 0;
}

// Larger of a stored lastSeenAt (null or finite) and a finite patch value.
function maxSeenAt(stored, value) {
  return stored === null ? value : Math.max(stored, value);
}

// True when `patch` has its own field `key` (prototype keys are ignored).
function hasField(patch, key) {
  return Object.prototype.hasOwnProperty.call(patch, key);
}

// Applies the known, correctly typed patch fields to `base` (a fresh v8 copy).
function applyPatch(base, patch) {
  for (const key of FLAG_KEYS) {
    if (hasField(patch, key) && isBool(patch[key])) base[key] = base[key] || patch[key];
  }
  for (const key of LEVEL_KEYS) {
    if (hasField(patch, key) && isHint(patch[key])) base[key] = Math.max(base[key], patch[key]);
  }
  if (hasField(patch, 'endingChosen') && isEnding(patch.endingChosen)) {
    // Highest Ending_Rank wins; values other than "A", "B", null are ignored.
    if (endingRank(patch.endingChosen) > endingRank(base.endingChosen)) {
      base.endingChosen = patch.endingChosen;
    }
  }
  if (hasField(patch, 'shownQuestIds') && isStringArray(patch.shownQuestIds)) {
    // Ordered union: stored order first, then new ids in patch order.
    base.shownQuestIds = normalizeShownIds([...base.shownQuestIds, ...patch.shownQuestIds]);
  }
  if (hasField(patch, 'shownThoughtIds') && isStringArray(patch.shownThoughtIds)) {
    // Same ordered union for thought ids (R7.9).
    base.shownThoughtIds = normalizeShownThoughtIds([...base.shownThoughtIds, ...patch.shownThoughtIds]);
  }
  if (hasField(patch, 'shownScareIds') && isStringArray(patch.shownScareIds)) {
    // Same ordered union for Scare_Ids (R8.10).
    base.shownScareIds = normalizeShownScareIds([...base.shownScareIds, ...patch.shownScareIds]);
  }
  if (hasField(patch, 'lastSeenAt') && Number.isFinite(patch.lastSeenAt)) {
    // Maximum wins; a stored null is lower than any finite value (R8.11).
    base.lastSeenAt = maxSeenAt(base.lastSeenAt, patch.lastSeenAt);
  }
  if (hasField(patch, 'calmMode') && isBool(patch.calmMode)) base.calmMode = patch.calmMode;
  return base;
}

// Pure, never throws. Merges a save patch into stored progress without
// reverting newer values: OR for flags, max for hint levels and lastSeenAt,
// union for ids, highest Ending_Rank for endingChosen, replace for calmMode.
// Unknown keys and wrong types in `patch` are ignored.
// Hint levels must pass the same isHint check as a loaded save (integer 0..3).
export function mergeProgress(stored, patch) {
  let base;
  try {
    base = validCurrentOrDefault(stored);
  } catch {
    base = defaultProgress();
  }
  if (!isPlainObject(patch)) return base;
  try {
    const copy = {
      ...base,
      shownQuestIds: [...base.shownQuestIds],
      shownThoughtIds: [...base.shownThoughtIds],
      shownScareIds: [...base.shownScareIds],
    };
    return applyPatch(copy, patch);
  } catch {
    // A throwing getter in `patch`: keep the stored values.
    return base;
  }
}

// Pure, never throws: valid v1 to v8 -> v8 with note catch-up for v1 to v6,
// anything else (including versions newer than 8) -> defaults.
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
    if (key === 'shownQuestIds') out[key] = normalizeShownIds(progress.shownQuestIds);
    else if (key === 'shownThoughtIds') out[key] = normalizeShownThoughtIds(progress.shownThoughtIds);
    else if (key === 'shownScareIds') out[key] = normalizeShownScareIds(progress.shownScareIds);
    else out[key] = progress[key];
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

// Pure reset: every field back to default except calmMode
// (shownThoughtIds, shownScareIds and lastSeenAt cleared too, R8.15).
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
