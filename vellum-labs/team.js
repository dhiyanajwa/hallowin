// Restore_Effect for the Vellum Labs team page. Reads the game's save
// (never writes it) and, after Ending_A, puts Mira back on her card.
import {
  DANIEL_RESTORED_ROLE,
  MIRA_CARD,
  readSavedProgress,
  shouldRestoreMira,
} from '../src/game/teamRestore.js';
// Drops "creator of HalloWin" from Daniel's role. Missing elements or a throw are ignored.
function restoreDanielRole(doc) {
  try {
    const daniel = doc.querySelector('[data-card="daniel"]');
    if (!daniel) return;
    const role = daniel.querySelector('.team-card__role');
    if (role) role.textContent = DANIEL_RESTORED_ROLE;
  } catch {
    // Mira is already restored; leave Daniel's card as it is.
  }
}
// Fills the blank "Developer" card with Mira. Returns true when it did. Never throws.
export function restoreTeamPage(doc, storage) {
  try {
    if (!shouldRestoreMira(readSavedProgress(storage))) return false;
    const card = doc.querySelector('[data-card="developer"]');
    if (!card) return false;
    const avatar = card.querySelector('.team-card__avatar');
    const name = card.querySelector('.team-card__name');
    const role = card.querySelector('.team-card__role');
    if (avatar) {
      avatar.src = `../${MIRA_CARD.avatar}`;
      avatar.alt = MIRA_CARD.alt;
    }
    if (name) {
      name.textContent = MIRA_CARD.name;
      name.hidden = false;
    }
    if (role) role.textContent = MIRA_CARD.role;
    card.classList.add('team-card--restored');
    restoreDanielRole(doc);
    return true;
  } catch {
    // Leave the blank card as it is.
    return false;
  }
}
// The localStorage getter itself can throw when storage is blocked.
function getStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
if (globalThis.document) restoreTeamPage(globalThis.document, getStorage());
