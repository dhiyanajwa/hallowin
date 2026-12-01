// Fourth_Wall: the shell that runs the fourth wall scares for one Desktop.
// Imported only by src/os/desktop.js. No top-level browser references.
//
// installFourthWall(options) ->
//   { destroy, hasShown, recordLateNightShown, notifyBlockChange, previousSeenAt }
//
// Every dependency is injectable with a browser default, so tests run on the
// fake DOM with fake timers and a fake store. Every injected call is wrapped:
// a throwing dependency skips the affected effect and the Fourth_Wall keeps
// running (R9.6, R9.12).

import { registerScare, fireScare } from '../game/scares.js';
import {
  SCARE_IDS,
  GLITCH_IDLE_MS,
  GLITCH_DURATION_MS,
  GHOST_IDLE_MS,
  DRIFT_TIME_MS,
  GHOST_PAUSE_MS,
  REDUCED_WAIT_MS,
  COME_BACK_TITLE,
  GLITCH_NAME,
  TAB_TITLE_MIN_LEVEL,
  FILE_GLITCH_MIN_LEVEL,
  GHOST_MIN_LEVEL,
  GHOST_MAX_CANCELLED,
  readPreviousSeenAt,
  pickGlitchIndex,
  ghostStartPoint,
  mayStartOnceOnly,
} from '../game/fourthWallRules.js';
import { updateProgress as defaultUpdateProgress, normalizeShownScareIds } from '../game/progress.js';

// Scare_Registry name of the Tab_Title_Scare. Not a Scare_Id: it may repeat
// and records nothing (R2.8, R2.9).
export const TAB_TITLE_SCARE_NAME = 'tabTitle';

// Scare_Registry name of the File_Name_Glitch. Also its Scare_Id (once only).
export const FILE_GLITCH_SCARE_NAME = 'fileGlitch';

// Classes the File_Name_Glitch reads and writes (rows from src/apps/explorer.js).
const UNLOCKED_ROW_CLASS = 'explorer__item--unlocked';
const ROW_NAME_SELECTOR = '.explorer__name';
const GLITCH_CLASS = 'explorer__name--glitch';

// Scare_Registry name of the Ghost_Cursor. Also its Scare_Id (once only).
export const GHOST_SCARE_NAME = 'ghostCursor';

// File the Ghost_Cursor opens, and its Explorer_Row id (R6.4, R6.16).
const GHOST_FILE_ID = 'note.txt';

// Ghost_Cursor_Element class (styled in styles/fourthWall.css).
export const GHOST_CLASS = 'fourth-wall__ghost';

// The Explorer_Icon: the Desktop icon for the File_Explorer. The taskbar and
// Start_Menu buttons share data-app-id, so the icon class narrows the match.
const EXPLORER_ICON_SELECTOR = '.desktop-icon[data-app-id="explorer"]';

// Taskbar height in px, as TASKBAR_HEIGHT in src/os/windowModel.js. Kept
// local: this module imports only scares.js, fourthWallRules.js, progress.js.
const TASKBAR_PX = 48;

const SVG_NS = 'http://www.w3.org/2000/svg';

// The Fourth_Wall that currently owns each registered scare name. A destroyed
// Fourth_Wall clears a registration only while it still owns it, so it never
// wipes the effect of a newer Fourth_Wall.
const scareOwners = new Map();

// Chapter flags in order, matching the chapterLevel rule of src/game/files.js.
// Kept local because this module may import only scares.js, fourthWallRules.js,
// and progress.js (design "Import rules preserved").
const CHAPTER_FLAGS = Object.freeze([
  'chapter1Complete', 'chapter2Complete', 'chapter3Complete',
  'chapter4Complete', 'chapter5Complete', 'chapter6Complete',
]);

// Chapter_Level: the largest N in 0..6 with chapter1Complete..chapterNComplete
// all exactly true. Never throws; a throwing getter stops the count.
export function chapterLevelOf(progress) {
  if (progress === null || typeof progress !== 'object') return 0;
  let level = 0;
  try {
    for (const key of CHAPTER_FLAGS) {
      if (progress[key] !== true) break;
      level += 1;
    }
  } catch {
    // Stop at the last good chapter.
  }
  return level;
}

// Player_Input event types (R1.7). Each one performs an Idle_Reset.
export const PLAYER_INPUT_EVENTS = Object.freeze([
  'keydown', 'pointerdown', 'pointermove', 'mousedown', 'mousemove', 'wheel', 'touchstart',
]);

// Listener options: passive, so the Game sees every event unchanged (R1.7).
const INPUT_LISTENER_OPTIONS = { passive: true, capture: true };

// Calls fn with args; returns fallback when fn is missing or throws (R9.12).
function safeCall(fn, fallback, ...args) {
  if (typeof fn !== 'function') return fallback;
  try {
    return fn(...args);
  } catch {
    return fallback;
  }
}

// Default Page_Hidden read from the document.
function defaultIsHidden(doc) {
  return () => Boolean(doc) && doc.visibilityState === 'hidden';
}

// Default visibility source: the document's visibilitychange event.
function defaultOnVisibilityChange(doc) {
  return (fn) => {
    if (!doc || typeof doc.addEventListener !== 'function') return () => {};
    const handler = () => fn(doc.visibilityState === 'hidden');
    doc.addEventListener('visibilitychange', handler);
    return () => {
      if (typeof doc.removeEventListener === 'function') {
        doc.removeEventListener('visibilitychange', handler);
      }
    };
  };
}

// Default Calm_Mode read: the class controls.js puts on the page root.
function defaultIsCalmMode(doc) {
  return () => Boolean(doc && doc.documentElement &&
    doc.documentElement.classList.contains('calm-mode'));
}

// Default Reduced_Motion read through matchMedia.
function defaultPrefersReducedMotion(doc) {
  return () => {
    const view = (doc && doc.defaultView) || globalThis;
    return Boolean(view && typeof view.matchMedia === 'function' &&
      view.matchMedia('(prefers-reduced-motion: reduce)').matches);
  };
}

// A clock reading as finite ms: accepts a number or a Date. Null otherwise.
function toMs(value) {
  if (value instanceof Date) value = value.getTime();
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

// getExplorer contract (supplied by the Desktop):
//   getExplorer() -> { rows, listEl } | null
//   - rows:   the live Explorer_Row elements of the File_Explorer list, in
//             order (an array or array-like). Each row has `data-file-id`, an
//             `aria-label`, an `explorer__item--<status>` class, and one
//             `.explorer__name` Row_Name span.
//   - listEl: the element that currently contains those rows.
//   It returns null when the Explorer_Window does not exist, is minimized, or
//   has no list (empty folder). Explorer_Visible holds when getExplorer()
//   returns an object with a rows list AND the page is not hidden; the
//   Fourth_Wall checks isHidden() itself, so a hidden page is never visible.
//   A row is "detached" (Explorer closed or rows rendered again) when it is no
//   longer connected or no longer inside the current listEl.

export function installFourthWall({
  doc = globalThis.document,
  root = doc ? doc.body : null,
  getExplorer = () => null,
  openFile = () => {},
  getProgress = () => null,
  clock = () => Date.now(),
  isHidden = defaultIsHidden(doc),
  onVisibilityChange = defaultOnVisibilityChange(doc),
  isCalmMode = defaultIsCalmMode(doc),
  onCalmModeChange = () => () => {},
  isTyping = () => false,
  isBlocked = () => false,
  prefersReducedMotion = defaultPrefersReducedMotion(doc),
  random = Math.random,
  setTimer = (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimer = (id) => globalThis.clearTimeout(id),
  updateProgress = defaultUpdateProgress,
  onCameBack = () => {},
  onGhostCursorOpened = () => {},
} = {}) {
  // ---- Fourth_Wall session state (design "Fourth_Wall session state") -----
  const state = {
    sessionScareIds: [],   // stored shownScareIds + ids started by this Desktop
    previousSeenAt: null,  // read once at install (R5.9)
    originalTitle: null,   // set while the Come_Back_Title is applied (task 5.2)
    glitch: null,          // active File_Name_Glitch: { rowEl, nameEl, fileName, timer }
    ghost: null,           // active Ghost_Attempt: { el, timers: Set }
    ghostCancelled: 0,     // cancelled Ghost_Attempts this Desktop
    glitchTimer: null,     // idle timer at GLITCH_IDLE_MS
    ghostTimer: null,      // idle timer at GHOST_IDLE_MS
    blocked: false,        // last Fourth_Wall_Block value seen by notifyBlockChange
    destroyed: false,
  };
  const timers = new Set(); // every pending timer id, cleared on destroy
  const cleanups = [];      // listener removals and unsubscribes

  // ---- Safe dependency reads -----------------------------------------------

  const readHidden = () => safeCall(isHidden, false) === true;
  const readBlocked = () => safeCall(isBlocked, false) === true;
  const readNow = () => toMs(safeCall(clock, null));
  const readCalm = () => safeCall(isCalmMode, false) === true;
  const readTyping = () => safeCall(isTyping, false) === true;
  const readLevel = () => chapterLevelOf(safeCall(getProgress, null));

  // ---- Timers --------------------------------------------------------------

  // One-shot timer that is forgotten when it fires and ignored after destroy.
  function startTimer(fn, ms) {
    let id = null;
    const run = () => {
      timers.delete(id);
      if (!state.destroyed) safeCall(fn, undefined);
    };
    id = safeCall(setTimer, null, run, ms);
    if (id !== null && id !== undefined) timers.add(id);
    return id;
  }

  function stopTimer(id) {
    if (id === null || id === undefined) return;
    timers.delete(id);
    safeCall(clearTimer, undefined, id);
  }

  // ---- Saves (never throw, R1.12, R5.8) ------------------------------------

  function save(patch) {
    if (state.destroyed) return;
    safeCall(updateProgress, undefined, patch);
  }

  // Saves { lastSeenAt: now }; skipped when the clock fails (R5.1, R5.2).
  function saveLastSeen() {
    const now = readNow();
    if (now !== null) save({ lastSeenAt: now });
  }

  // ---- Session_Scare_Ids (R1.10, R1.11, R1.12) -----------------------------

  // Adds a Scare_Id once and saves it. The id stays even if the save fails.
  function recordShown(scareId) {
    if (state.destroyed || !mayStartOnceOnly(scareId, state.sessionScareIds)) return false;
    state.sessionScareIds.push(scareId);
    save({ shownScareIds: [scareId] });
    return true;
  }

  function hasShown(scareId) {
    if (state.destroyed) return true; // no late start from a dead Desktop
    return SCARE_IDS.includes(scareId) && state.sessionScareIds.includes(scareId);
  }

  // The only writer of 'lateNight' (R4.8), reached from onLateNightShown.
  function recordLateNightShown() {
    recordShown('lateNight');
  }

  // ---- Running effects -----------------------------------------------------

  // Puts the Original_Title back if the Come_Back_Title is set (task 5.2).
  function restoreTitle() {
    if (state.originalTitle === null) return;
    const title = state.originalTitle;
    state.originalTitle = null;
    if (doc) safeCall(() => { doc.title = title; }, undefined);
  }

  // ---- Tab_Title_Scare (R2) ------------------------------------------------

  // The registered 'tabTitle' effect, run only through fireScare (R1.1).
  // Re-checks the Fourth_Wall_Block and drops the start without any change
  // (R1.6). Keeps an Original_Title already stored (R2.5). Records nothing,
  // saves nothing, announces nothing (R2.9, R2.10).
  function tabTitleEffect() {
    if (state.destroyed || !doc) return;
    if (readBlocked() || readCalm() || readTyping()) return;
    safeCall(() => {
      if (state.originalTitle === null) state.originalTitle = String(doc.title);
      doc.title = COME_BACK_TITLE;
    }, undefined);
  }

  // Hidden transition at Chapter_Level 2 or more asks the gate (R2.1, R2.4).
  function requestTabTitle() {
    if (readLevel() < TAB_TITLE_MIN_LEVEL) return;
    safeCall(fireScare, false, TAB_TITLE_SCARE_NAME);
  }

  // Ends a File_Name_Glitch with the real name shown (R3.3, R3.7, R3.8, R3.9).
  // Writing to a detached Row_Name is harmless: rows rendered again already
  // show their real names.
  function endGlitch() {
    const glitch = state.glitch;
    if (!glitch) return;
    state.glitch = null;
    stopTimer(glitch.timer);
    safeCall(() => {
      glitch.nameEl.textContent = glitch.fileName;
      glitch.nameEl.classList.remove(GLITCH_CLASS);
    }, undefined);
  }

  // ---- File_Name_Glitch (R3) -------------------------------------------------

  // The live Explorer as { rows: Element[], listEl }, or null when the
  // Explorer is not visible (closed, minimized, page hidden) or getExplorer
  // fails or returns something unusable.
  function readExplorer() {
    if (readHidden()) return null;
    return safeCall(() => {
      const explorer = getExplorer();
      if (!explorer || typeof explorer !== 'object' || explorer.rows == null) return null;
      return { rows: Array.from(explorer.rows), listEl: explorer.listEl || null };
    }, null);
  }

  // True while rowEl is still a live row of the visible Explorer: connected,
  // inside the current list, and still holding nameEl (R3.8).
  function isRowLive(rowEl, nameEl) {
    const explorer = readExplorer();
    if (!explorer) return false;
    return safeCall(() => {
      if (rowEl.isConnected === false || nameEl.isConnected === false) return false;
      if (!explorer.rows.includes(rowEl)) return false;
      if (explorer.listEl && !explorer.listEl.contains(rowEl)) return false;
      return rowEl.contains(nameEl);
    }, false);
  }

  // Ends the glitch early when its row closed, minimized, or rendered again.
  function checkGlitch() {
    const glitch = state.glitch;
    if (glitch && !isRowLive(glitch.rowEl, glitch.nameEl)) endGlitch();
  }

  // Unlocked rows that have a Row_Name, as { rowEl, nameEl } (R3.2).
  function unlockedRows(rows) {
    const found = [];
    for (const rowEl of rows) {
      const nameEl = safeCall(() => (
        rowEl.classList.contains(UNLOCKED_ROW_CLASS) ? rowEl.querySelector(ROW_NAME_SELECTOR) : null
      ), null);
      if (nameEl) found.push({ rowEl, nameEl });
    }
    return found;
  }

  // The registered 'fileGlitch' effect, run only through fireScare (R1.1).
  // Re-checks the block and the once-only rule (R1.6, R1.11), swaps only the
  // Row_Name text (R3.4), and records fileGlitch before returning (R1.10).
  // The row's aria-label, attributes, handlers, focus, and selection are not
  // touched, and nothing is announced (R3.4, R3.5).
  function fileGlitchEffect() {
    if (state.destroyed || state.glitch) return;
    if (readBlocked() || readCalm() || readTyping()) return;
    if (!mayStartOnceOnly(FILE_GLITCH_SCARE_NAME, state.sessionScareIds)) return;
    const explorer = readExplorer();
    if (!explorer) return;
    const candidates = unlockedRows(explorer.rows);
    const index = pickGlitchIndex(candidates.length, safeCall(random, NaN));
    if (index < 0) return; // R3.11: no unlocked row, show and record nothing
    const { rowEl, nameEl } = candidates[index];
    const fileName = safeCall(() => String(nameEl.textContent), null);
    if (fileName === null) return;
    const flicker = safeCall(prefersReducedMotion, true) !== true; // R3.6, R3.7
    const swapped = safeCall(() => {
      nameEl.textContent = GLITCH_NAME;
      if (flicker) nameEl.classList.add(GLITCH_CLASS);
      return true;
    }, false);
    if (!swapped) {
      safeCall(() => { nameEl.textContent = fileName; nameEl.classList.remove(GLITCH_CLASS); }, undefined);
      return;
    }
    state.glitch = { rowEl, nameEl, fileName, timer: null };
    state.glitch.timer = startTimer(endGlitch, GLITCH_DURATION_MS); // R3.3
    recordShown(FILE_GLITCH_SCARE_NAME);
  }

  // Glitch_Idle_Time reached with Explorer_Visible at Chapter_Level 2 or more
  // and fileGlitch not yet shown: ask the gate (R3.1).
  function requestFileGlitch() {
    if (state.glitch) return;
    if (!mayStartOnceOnly(FILE_GLITCH_SCARE_NAME, state.sessionScareIds)) return;
    if (readLevel() < FILE_GLITCH_MIN_LEVEL) return;
    if (!readExplorer()) return;
    safeCall(fireScare, false, FILE_GLITCH_SCARE_NAME);
  }

  // Ends a Ghost_Attempt: removes the element and every attempt timer at once.
  // A cancelled attempt counts once and records nothing (R6.8 to R6.10).
  function endGhost({ cancelled = true } = {}) {
    const ghost = state.ghost;
    if (!ghost) return;
    state.ghost = null;
    for (const id of ghost.timers) stopTimer(id);
    ghost.timers.clear();
    safeCall(() => ghost.el.remove(), undefined);
    if (cancelled) state.ghostCancelled += 1;
  }

  // ---- Ghost_Cursor (R6) -----------------------------------------------------

  // Center { x, y } of an element's box, or null without a usable box.
  function centerOf(el) {
    return safeCall(() => {
      if (!el || typeof el.getBoundingClientRect !== 'function') return null;
      const box = el.getBoundingClientRect();
      if (!box) return null;
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
    }, null);
  }

  // The note.txt Explorer_Row while Explorer_Visible, else null.
  function noteRow() {
    const explorer = readExplorer();
    if (!explorer) return null;
    const fileIdOf = (row) => safeCall(() => (
      (row.dataset && row.dataset.fileId) || row.getAttribute('data-file-id')
    ), null);
    return explorer.rows.find((row) => fileIdOf(row) === GHOST_FILE_ID) || null;
  }

  // The Explorer_Icon, searched in the Desktop root first, then the document.
  function explorerIcon() {
    for (const scope of [root, doc]) {
      const el = safeCall(() => scope.querySelector(EXPLORER_ICON_SELECTOR), null);
      if (el) return el;
    }
    return null;
  }

  // Center of the Ghost_Target: the note.txt row while Explorer_Visible, else
  // the Explorer_Icon. Null when neither has a usable box (R6.15).
  function ghostTargetCenter() {
    return centerOf(noteRow()) || centerOf(explorerIcon());
  }

  // Work_Area size { width, height }: the viewport minus the Taskbar.
  // Null when the viewport size cannot be read.
  function readWorkArea() {
    return safeCall(() => {
      const view = (doc && doc.defaultView) || globalThis;
      const width = Number(view.innerWidth);
      const height = Number(view.innerHeight) - TASKBAR_PX;
      if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
      return { width: Math.max(0, width), height: Math.max(0, height) };
    }, null);
  }

  // The Ghost_Cursor_Element: an original curved wisp with one dot, drawn in
  // code (R6.14). Hidden from assistive tech, not focusable, never hit by the
  // real pointer (R6.2). Its tip sits at the element's top-left corner, so a
  // translate to a point puts the tip on that point.
  function createGhostElement() {
    const mk = (tag, attrs) => {
      const el = typeof doc.createElementNS === 'function'
        ? doc.createElementNS(SVG_NS, tag)
        : doc.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      return el;
    };
    const svg = mk('svg', {
      class: GHOST_CLASS,
      viewBox: '0 0 24 24',
      width: '24',
      height: '24',
      'aria-hidden': 'true',
      focusable: 'false',
    });
    // An HTML fallback element (test DOM) reads its class from className.
    if (typeof svg.className === 'string') svg.className = GHOST_CLASS;
    svg.style.setProperty('pointer-events', 'none');
    const wisp = mk('path', {
      d: 'M1 1 C7 4.5 13 8 19 12.5 C15 13 12.5 14.5 10.5 21 C8.5 14.5 6 8.5 1 1 Z',
      fill: '#eef2ff',
      stroke: '#2a2f3d',
      'stroke-width': '1.2',
      'stroke-linejoin': 'round',
    });
    const dot = mk('circle', { cx: '9.5', cy: '10', r: '1.3', fill: '#2a2f3d' });
    svg.append(wisp, dot);
    return svg;
  }

  // Moves the Ghost_Cursor_Element's tip to point (transform only).
  function placeGhost(el, point) {
    safeCall(() => {
      el.style.setProperty('transform', `translate(${point.x}px, ${point.y}px)`);
    }, undefined);
  }

  // Starts a timer that belongs to the Ghost_Attempt. Its callback re-checks
  // the Fourth_Wall_Block (and Calm_Mode and the page visibility) first, and
  // cancels the attempt if one holds, so a missed notification never leaves
  // the cursor on screen (R6.9). A timer that cannot start cancels the attempt.
  function ghostStep(ghost, fn, ms) {
    if (state.ghost !== ghost) return;
    let id = null;
    id = startTimer(() => {
      ghost.timers.delete(id);
      if (state.ghost !== ghost) return;
      if (readBlocked() || readCalm() || readHidden()) {
        endGhost({ cancelled: true });
        return;
      }
      fn();
    }, ms);
    if (id === null || id === undefined) endGhost({ cancelled: true });
    else ghost.timers.add(id);
  }

  // The Ghost_Attempt reached note.txt: remove the element, open the file
  // through the Desktop, record ghostCursor, and fire the hook once (R6.6).
  function completeGhost(ghost) {
    if (state.ghost !== ghost) return;
    endGhost({ cancelled: false });
    safeCall(openFile, undefined, GHOST_FILE_ID);
    recordShown(GHOST_SCARE_NAME);
    if (!state.destroyed) safeCall(onGhostCursorOpened, undefined);
  }

  // The registered 'ghostCursor' effect, run only through fireScare (R1.1).
  // Re-checks the block and the once-only rule and drops the start without a
  // change or a count (R1.6, R1.11). With no Ghost_Target it starts and counts
  // nothing (R6.15). Never locks or captures the pointer, sets no cursor
  // value, dispatches no event, and moves no focus (R6.13, R10.5).
  function ghostCursorEffect() {
    if (state.destroyed || state.ghost || !doc || !root) return;
    if (readBlocked() || readCalm() || readTyping() || readHidden()) return;
    if (!mayStartOnceOnly(GHOST_SCARE_NAME, state.sessionScareIds)) return;
    if (state.ghostCancelled >= GHOST_MAX_CANCELLED) return;
    const target = ghostTargetCenter();
    if (!target) return;
    const el = safeCall(createGhostElement, null);
    if (!el) return;
    const reduced = safeCall(prefersReducedMotion, true) === true;
    const start = reduced
      ? target
      : ghostStartPoint(safeCall(random, NaN), readWorkArea()) || { x: 0, y: 0 };
    placeGhost(el, start);
    if (!safeCall(() => { root.appendChild(el); return true; }, false)) return;
    const ghost = { el, timers: new Set() };
    state.ghost = ghost;
    if (reduced) {
      // R6.5: at the target with no movement, then the Reduced_Wait.
      ghostStep(ghost, () => completeGhost(ghost), REDUCED_WAIT_MS);
      return;
    }
    // R6.3: on the next step, read the box so the start position is styled,
    // then set the target; the CSS transform transition draws the drift.
    ghostStep(ghost, () => {
      safeCall(() => el.getBoundingClientRect(), undefined);
      placeGhost(el, target);
    }, 0);
    // R6.4: the Drift_Time, then the Ghost_Pause, then open note.txt.
    ghostStep(ghost, () => {
      ghostStep(ghost, () => completeGhost(ghost), GHOST_PAUSE_MS);
    }, DRIFT_TIME_MS);
  }

  // Ghost_Idle_Time reached at Chapter_Level 4 or more, with ghostCursor not
  // yet shown and fewer than two cancelled attempts: ask the gate (R6.1,
  // R6.11, R6.12). A start the gate drops counts nothing.
  function requestGhostCursor() {
    if (state.ghost) return;
    if (!mayStartOnceOnly(GHOST_SCARE_NAME, state.sessionScareIds)) return;
    if (state.ghostCancelled >= GHOST_MAX_CANCELLED) return;
    if (readLevel() < GHOST_MIN_LEVEL) return;
    safeCall(fireScare, false, GHOST_SCARE_NAME);
  }

  // Ends every running effect right away (block on, Calm_Mode on, destroy).
  function stopRunningEffects() {
    endGlitch();
    endGhost();
  }

  // ---- Idle tracking (Idle_Reset) ------------------------------------------

  function clearIdleTimers() {
    stopTimer(state.glitchTimer);
    stopTimer(state.ghostTimer);
    state.glitchTimer = null;
    state.ghostTimer = null;
  }

  // Re-arms both idle timers. Idle_Time counts only while the page is visible
  // and the Fourth_Wall_Block is false, so neither timer runs otherwise.
  function idleReset() {
    if (state.destroyed) return;
    clearIdleTimers();
    if (readHidden() || readBlocked()) return;
    state.glitchTimer = startTimer(onGlitchIdle, GLITCH_IDLE_MS);
    state.ghostTimer = startTimer(onGhostIdle, GHOST_IDLE_MS);
  }

  // Glitch_Idle_Time reached: try the File_Name_Glitch (R3.1).
  function onGlitchIdle() {
    state.glitchTimer = null;
    requestFileGlitch();
  }

  // Ghost_Idle_Time reached: try the Ghost_Cursor (R6.1).
  function onGhostIdle() {
    state.ghostTimer = null;
    requestGhostCursor();
  }

  // ---- Event handlers ------------------------------------------------------

  // Player_Input: passive, never cancels or stops the event (R1.7).
  function onPlayerInput() {
    if (state.destroyed) return;
    endGhost(); // R6.8: any input ends a Ghost_Attempt in the same handler
    checkGlitch(); // R3.8: a closed or re-rendered Explorer ends the glitch
    idleReset();
  }

  // Page visibility changed. The hidden save runs whatever the other state (R5.2).
  function onVisibility(hiddenArg) {
    if (state.destroyed) return;
    const hidden = typeof hiddenArg === 'boolean' ? hiddenArg : readHidden();
    if (hidden) onHidden();
    else onVisible();
  }

  // Hidden transition: save lastSeenAt, end the attempt, stop counting idle,
  // then ask for the Tab_Title_Scare (R2.1, R2.8: may repeat on every hide).
  function onHidden() {
    saveLastSeen();
    endGhost(); // R6.9: a hidden page ends a Ghost_Attempt
    endGlitch(); // a hidden page means the Explorer is not visible
    clearIdleTimers();
    requestTabTitle();
  }

  // Visible transition: restore the title in this handler (R2.3), then Idle_Reset.
  function onVisible() {
    restoreTitle();
    idleReset();
  }

  // Calm_Mode changed: on ends every effect and restores the title at once.
  function onCalm(on) {
    if (state.destroyed || on !== true) return;
    stopRunningEffects();
    restoreTitle();
  }

  // Fourth_Wall_Block may have changed: false -> true ends running effects,
  // true -> false is an Idle_Reset (R3.9, R6.9).
  function notifyBlockChange() {
    if (state.destroyed) return;
    const blocked = readBlocked();
    if (blocked === state.blocked) return;
    state.blocked = blocked;
    if (blocked) {
      stopRunningEffects();
      clearIdleTimers();
    } else {
      idleReset();
    }
  }

  // ---- Install -------------------------------------------------------------

  // Session_Scare_Ids and Previous_Seen_At come from the stored progress,
  // read before the install-time save (R5.1, R5.9).
  const stored = safeCall(getProgress, null);
  state.sessionScareIds = normalizeShownScareIds(
    safeCall(() => (stored ? stored.shownScareIds : []), []),
  );
  state.previousSeenAt = readPreviousSeenAt(stored);
  state.blocked = readBlocked();
  saveLastSeen();

  // The Tab_Title_Scare, File_Name_Glitch, and Ghost_Cursor effects in the
  // Scare_Registry (R1.1). This instance owns them until destroy or a newer
  // Fourth_Wall registers.
  const owner = {};
  const ownedScares = [
    [TAB_TITLE_SCARE_NAME, tabTitleEffect],
    [FILE_GLITCH_SCARE_NAME, fileGlitchEffect],
    [GHOST_SCARE_NAME, ghostCursorEffect],
  ];
  for (const [name, effect] of ownedScares) {
    scareOwners.set(name, owner);
    safeCall(registerScare, undefined, name, effect);
  }

  // Player_Input listeners on the document (R1.7).
  if (doc && typeof doc.addEventListener === 'function') {
    for (const type of PLAYER_INPUT_EVENTS) {
      safeCall(() => doc.addEventListener(type, onPlayerInput, INPUT_LISTENER_OPTIONS), undefined);
      cleanups.push(() => doc.removeEventListener(type, onPlayerInput, INPUT_LISTENER_OPTIONS));
    }
  }
  cleanups.push(safeCall(onVisibilityChange, null, onVisibility));
  cleanups.push(safeCall(onCalmModeChange, null, onCalm));

  idleReset();

  // ---- Teardown --------------------------------------------------------------

  // Ends every effect, clears timers and listeners, saves nothing, fires no hook.
  function destroy() {
    if (state.destroyed) return;
    stopRunningEffects();
    restoreTitle();
    clearIdleTimers();
    for (const id of [...timers]) stopTimer(id);
    for (const cleanup of cleanups) safeCall(cleanup, undefined);
    cleanups.length = 0;
    state.destroyed = true;
    // A dead Fourth_Wall's effects do nothing: re-register a no-op for each
    // name this instance still owns (like the Atmosphere's destroy).
    for (const [name] of ownedScares) {
      if (scareOwners.get(name) !== owner) continue;
      scareOwners.delete(name);
      safeCall(registerScare, undefined, name, () => {});
    }
  }

  return {
    destroy,
    hasShown,
    recordLateNightShown,
    notifyBlockChange,
    // Read-only: the Desktop decides onCameBack from it (R5.3, R5.9).
    get previousSeenAt() {
      return state.previousSeenAt;
    },
  };
}
