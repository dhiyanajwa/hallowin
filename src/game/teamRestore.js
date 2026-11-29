// Restore_Decision for the Vellum Labs team page (vellum-labs/team.html).
// Pure helpers, no top-level browser references. Reads the save, never writes it.
import { deserializeProgress, STORAGE_KEY } from './progress.js';
// What fills the blank "Developer" card. avatar is relative to the site root.
export const MIRA_CARD = Object.freeze({
  name: 'Mira Hale',
  role: 'Lead Developer, creator of HalloWin',
  avatar: 'assets/images/mira-avatar.svg',
  alt: 'Mira Hale',
});
// Daniel's role text once Mira is restored (drops "creator of HalloWin").
export const DANIEL_RESTORED_ROLE = 'Senior Developer';
// Raw saved progress string -> true only after Ending_A. Never throws.
// Saves of versions 1 to 4 migrate with endingChosen null, so they never restore.
export function shouldRestoreMira(raw) {
  try {
    return typeof raw === 'string' && deserializeProgress(raw).endingChosen === 'A';
  } catch {
    return false;
  }
}
// Raw save string from `storage`, or null if storage is missing or throws.
export function readSavedProgress(storage) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return null;
    const raw = storage.getItem(STORAGE_KEY);
    return typeof raw === 'string' ? raw : null;
  } catch {
    return null;
  }
}
