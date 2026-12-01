// Fourth_Wall_Rules: pure constants and decisions for the Fourth_Wall scares.
// Imports only ./progress.js. No DOM, no storage, no timers, never throws.

import { SCARE_IDS } from './progress.js';

// Re-exported so progress.js stays the single source of the Scare_Id list.
export { SCARE_IDS } from './progress.js';

// Timing and thresholds in ms.
export const GLITCH_IDLE_MS = 3000;
export const GLITCH_DURATION_MS = 400;
export const GHOST_IDLE_MS = 20000;
export const DRIFT_TIME_MS = 2000;
export const GHOST_PAUSE_MS = 500;
export const REDUCED_WAIT_MS = 1000;
export const ABSENCE_THRESHOLD_MS = 43200000; // 12 hours

// Exact player-facing text.
export const COME_BACK_TITLE = 'come back...';
export const GLITCH_NAME = 'n_corvin';
export const LATE_NIGHT_MESSAGE = 'Up late again? So was she.';

// Minimum Chapter_Level for each scare.
export const TAB_TITLE_MIN_LEVEL = 2;
export const FILE_GLITCH_MIN_LEVEL = 2;
export const GHOST_MIN_LEVEL = 4;

// Cancelled Ghost_Attempts after which no more start for this Desktop.
export const GHOST_MAX_CANCELLED = 2;

// True for a Local_Hour of 0, 1, 2, or 3 (the Late_Night_Window, R4.11).
export function isLateNightHour(hour) {
  return Number.isInteger(hour) && hour >= 0 && hour <= 3;
}

// True when prev is finite and now - prev is at least the Absence_Threshold (R5.3, R5.4).
export function isLongAbsence(prev, now) {
  if (!Number.isFinite(prev) || !Number.isFinite(now)) return false;
  return now - prev >= ABSENCE_THRESHOLD_MS;
}

// Previous_Seen_At from stored progress: a finite lastSeenAt, else null (R5.9).
export function readPreviousSeenAt(progress) {
  try {
    if (!progress || typeof progress !== 'object') return null;
    const value = progress.lastSeenAt;
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

// Index of the unlocked row to glitch from a Random_Source value (R3.2).
// Returns -1 with no unlocked rows or an invalid random value.
export function pickGlitchIndex(unlockedCount, random) {
  if (!Number.isInteger(unlockedCount) || unlockedCount < 1) return -1;
  if (!Number.isFinite(random)) return -1;
  const index = Math.floor(random * unlockedCount);
  return Math.min(Math.max(index, 0), unlockedCount - 1);
}

// A point { x, y } on the Work_Area edge from a Random_Source value (R6.3).
// area is { width, height }; the random value walks the perimeter clockwise
// from the top-left corner. Returns null for invalid input.
export function ghostStartPoint(random, area) {
  if (!Number.isFinite(random) || !isValidArea(area)) return null;
  const w = area.width;
  const h = area.height;
  const d = Math.min(Math.max(random, 0), 1) * 2 * (w + h);
  if (d <= w) return { x: d, y: 0 };                  // top edge
  if (d <= w + h) return { x: w, y: d - w };          // right edge
  if (d <= 2 * w + h) return { x: 2 * w + h - d, y: h }; // bottom edge
  return { x: 0, y: 2 * (w + h) - d };                // left edge
}

// Area check for ghostStartPoint: finite, non-negative width and height.
function isValidArea(area) {
  try {
    return Boolean(area) && typeof area === 'object' &&
      Number.isFinite(area.width) && area.width >= 0 &&
      Number.isFinite(area.height) && area.height >= 0;
  } catch {
    return false;
  }
}

// True when scareId is a Scare_Id not yet in sessionScareIds (R1.11).
// False for an unknown id or a non-array list.
export function mayStartOnceOnly(scareId, sessionScareIds) {
  if (!SCARE_IDS.includes(scareId)) return false;
  if (!Array.isArray(sessionScareIds)) return false;
  return !sessionScareIds.includes(scareId);
}
