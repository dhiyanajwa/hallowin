// Desktop shell: wallpaper, icon grid, windows layer, taskbar, start menu,
// toast host, dim overlay, and the #dialog-layer (outside the inert subtree).
//
// mountDesktop(root, opts) -> { element, destroy, wm, openApp, openFile, refreshFileStates,
//   markShown, getProgress, ... }
//
// opts (all optional):
//   progress     in-memory progress object (default loadProgress())
//   announce     (text) => void (default: shared live region when present)
//   screen       () => ({ width, height }) (default: window size)
//   onReset      called after a confirmed "Reset game" (Start_Menu footer)
//   renderers    overrides for { explorer, notes, recycle, contacts, pythonNotes,
//                noteWindow, scratchpad } (default: real apps)
//   runner, loadProgress, saveProgress, noteKeystroke, openPuzzleDialog: injectable deps
//   onSolved     ({ route, stdout, handle, api }) => void. Stub hook until task 12.
//   doc          document (default globalThis.document)
//   requestWallpaperScare / requestCorvinMessage  scare requests after a Success_Flow
//   Quest hooks (Phase 3, all default to no-ops, never called after destroy):
//   onDesktopShown           via markShown(), once per Desktop
//   onAppOpened(appId)       a pinned app window was newly opened
//   onDiaryOpenedAfterSolve  the Chapter 1 success flow opened the diary
//   onFileOpenedAfterSolve(fileId)  the Chapter 2 or 3 success flow opened its reward
//   onDialogOpen / onDialogClose  an Unlock_Dialog opened / closed
//   Chapters 4 to 6 (all optional; without them the Desktop behaves as before):
//   now                      () => Date, clock for the Trace_Window and the Countdown
//   requestCorvinSecond      scare request after the Chapter 5 reward
//   onCountdownEnded         the Countdown reached 00:00 (once per Desktop)
//   onCalmModeChange, isHidden, onVisibilityChange  Countdown subscriptions
//     (defaults: controls.js onCalmModeChange, doc.visibilityState, visibilitychange)
//   showSignInToast({ silent })  shows the Sign_In_Toast when Ending_B starts
//   onEndingChosen(choice)       called once per choice with 'A' or 'B' (R12.8)
//   Inner thoughts: setShownThoughtIds(ids) updates the Thoughts_Window (thoughts.txt);
//   thoughtHost is the parent element for the Thought_Bubble.
import { createWindowManager } from './windowManager.js';
import { GAME_TITLE } from './boot.js';
import { createTaskbar } from './taskbar.js';
import { createStartMenu, PINNED_APPS, fillAppIcon } from './startMenu.js';
import { moveIndex, gridRows } from './iconGrid.js';
import { onCalmModeChange } from './controls.js';
import { createCountdownClock } from './countdownClock.js';
import {
  FILES, LATE_FILES, listFiles, chapterLevel, routeOpen, prerequisiteLine,
  THOUGHTS_FILE, listExplorerFiles,
} from '../game/files.js';
import { getThought, THOUGHT_IDS, THOUGHTS_EMPTY_TEXT } from '../game/thoughts.js';
import { loadProgress, saveProgress, mergeProgress, isCurrentProgress } from '../game/progress.js';
import { NOTE_LINES, renderNotes } from '../apps/notes.js';
import { renderExplorer, renderRecycleBin } from '../apps/explorer.js';
import { renderContacts } from '../apps/contacts.js';
import { renderPythonNotes, renderNoteWindow, LOCKED_TEXT } from '../apps/pythonNotes.js';
import { renderScratchpad } from '../apps/pythonEditor.js';
import { getNote, noteStatus } from '../game/pythonNotesCatalog.js';
import { CHAPTER1_PUZZLE, DIARY_LINES } from '../chapters/chapter1.js';
import { CHAPTER2_PUZZLE, MESSAGE_LINES } from '../chapters/chapter2.js';
import { CHAPTER3_PUZZLE, CONTACT_CARDS } from '../chapters/chapter3.js';
import { CHAPTER4_PUZZLE, DESIGN_FILE_LINES } from '../chapters/chapter4.js';
import { CHAPTER5_PUZZLE, DOOR_LOG_LINES } from '../chapters/chapter5.js';
import { CHAPTER6_PUZZLE, buildTraceLines } from '../chapters/chapter6.js';
import { openPuzzleDialog } from '../game/puzzleDialog.js';
import { openUnlockDialog } from '../game/unlockDialog.js';
import { createFocusTrap } from '../game/focusTrap.js';
import {
  MIRA_MESSAGE, MIRA_TITLE, TYPE_INTERVAL_MS, CREDITS_TITLE,
  ENDING_B_TIME, ENDING_B_DATE, CHOICE_TITLE, CHOICE_MESSAGE, CHOICE_SEND, CHOICE_CLOSE,
  typedPrefix, creditsLines, createEndingState, reduceEnding,
} from '../game/ending.js';
import { playSuccessChime } from '../game/chime.js';
import { PythonRunner } from '../game/pythonRunner.js';

export const DESKTOP_ICONS = PINNED_APPS;
export const ICON_CELL_PX = 104; // 96px icon + 8px gap
export const TASKBAR_PX = 48;

const APP_CONFIG = Object.freeze({
  explorer: { id: 'app:explorer', title: 'File Explorer' },
  notes: { id: 'app:notes', title: 'Notes' },
  recycle: { id: 'app:recycle', title: 'Recycle Bin' },
  pythonNotes: { id: 'app:pythonNotes', title: 'Python Notes' },
});

// Default sizes of the Python Notes windows (R8.8, R8.9). The Window_Manager
// clamps them to the Work_Area; the smallest one (1280x720) is 1280x672, so
// each fits from 1280x720 to 1920x1080. A 560px Scratchpad holds the Code_Box,
// Run_Button, status line, and more than four Output_Area lines.
export const PYTHON_NOTES_WINDOW_SIZES = Object.freeze({
  folder: Object.freeze({ w: 600, h: 480 }),
  note: Object.freeze({ w: 640, h: 560 }),
  scratchpad: Object.freeze({ w: 640, h: 560 }),
});

const EMPTY_TEXT = Object.freeze({
  notes: 'Nothing here yet.',
  recycle: 'Recycle Bin is empty.',
});

// Progress fields the Desktop owns (design.md "Field ownership", R8.8).
const DESKTOP_FIELDS = Object.freeze([
  'chapter1Complete', 'chapter1HintLevel',
  'chapter2Complete', 'chapter2HintLevel',
  'chapter3Complete', 'chapter3HintLevel',
  'chapter4Complete', 'chapter4HintLevel',
  'chapter5Complete', 'chapter5HintLevel',
  'chapter6Complete', 'chapter6HintLevel',
  'endingChosen',
]);

// Puzzle_Definition per puzzle Route, chapter1 to chapter6 (R11.1).
const PUZZLES = Object.freeze({
  chapter1: CHAPTER1_PUZZLE,
  chapter2: CHAPTER2_PUZZLE,
  chapter3: CHAPTER3_PUZZLE,
  chapter4: CHAPTER4_PUZZLE,
  chapter5: CHAPTER5_PUZZLE,
  chapter6: CHAPTER6_PUZZLE,
});

// What each Success_Flow saves, opens, reports, and requests (R4, R7, R8).
// onSolve runs right after the save; afterReward runs after the scare request.
const SOLVE_FLOWS = Object.freeze({
  chapter1: Object.freeze({ completeKey: 'chapter1Complete', rewardFileId: 'mira_diary.txt', scare: 'requestWallpaperScare' }),
  chapter2: Object.freeze({ completeKey: 'chapter2Complete', rewardFileId: 'messages.db', scare: 'requestCorvinMessage' }),
  chapter3: Object.freeze({ completeKey: 'chapter3Complete', rewardFileId: 'contacts.zip', scare: null }),
  chapter4: Object.freeze({ completeKey: 'chapter4Complete', rewardFileId: 'Private/', scare: null }),
  chapter5: Object.freeze({ completeKey: 'chapter5Complete', rewardFileId: 'door_log.csv', scare: 'requestCorvinSecond', afterReward: 'startCountdown' }),
  chapter6: Object.freeze({ completeKey: 'chapter6Complete', rewardFileId: 'trace.exe', scare: null, onSolve: 'stopCountdown' }),
});

// Notes content per file id. note.txt and mira_diary.txt are not focusable.
// `build(clock)` makes the lines when the window opens (trace.exe, R10.3).
const NOTES_CONTENT = Object.freeze({
  'note.txt': Object.freeze({ lines: NOTE_LINES, handwriting: true }),
  'mira_diary.txt': Object.freeze({ lines: DIARY_LINES, handwriting: false }),
  'messages.db': Object.freeze({ lines: MESSAGE_LINES, handwriting: false, focusable: true, label: 'messages.db' }),
  'Private/': Object.freeze({ lines: DESIGN_FILE_LINES, handwriting: false, focusable: true, label: 'Private/' }),
  'door_log.csv': Object.freeze({ lines: DOOR_LOG_LINES, handwriting: false, focusable: true, label: 'door_log.csv' }),
  'trace.exe': Object.freeze({ build: buildTraceLines, handwriting: false, focusable: true, label: 'trace.exe' }),
});

// Own-property lookup, so keys such as "constructor" or "__proto__" find nothing.
function ownValue(table, key) {
  if (typeof key !== 'string') return null;
  return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : null;
}

// Puzzle_Definition for a puzzleId, or null (own properties only, R8.1, R8.2).
export function puzzleFor(puzzleId) {
  return ownValue(PUZZLES, puzzleId);
}

// What a Story_File opens ('notes' | 'contacts' | 'ending'), or null.
function opensFor(fileId) {
  for (const file of [...FILES, ...LATE_FILES]) {
    if (file.id === fileId) return file.opens;
  }
  return null;
}

// Catalog thought ids only, each once, in stored order. Never throws.
function cleanThoughtIds(list) {
  const out = [];
  try {
    if (!Array.isArray(list)) return out;
    for (const id of list) {
      if (typeof id === 'string' && THOUGHT_IDS.includes(id) && !out.includes(id)) out.push(id);
    }
  } catch {
    // A broken list reads as what was collected so far.
  }
  return out;
}

// Thought texts for a list of clean ids.
function thoughtTexts(ids) {
  return ids.map((id) => getThought(id)).filter(Boolean).map((t) => t.text);
}

// Copies only the listed own fields of `obj` into a new object.
function pick(obj, keys) {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) out[key] = obj[key];
  }
  return out;
}

export function mountDesktop(root, opts = {}) {
  const doc = opts.doc || root.ownerDocument || globalThis.document;
  const view = doc.defaultView || null;
  const renderers = opts.renderers || {};
  const announce = typeof opts.announce === 'function' ? opts.announce : () => {};
  const loadProgressFn = opts.loadProgress || loadProgress;
  const saveProgressFn = opts.saveProgress || saveProgress;
  const renderNotesFn = renderers.notes || renderNotes;
  const renderExplorerFn = renderers.explorer || renderExplorer;
  const renderRecycleFn = renderers.recycle || renderRecycleBin;
  const renderContactsFn = renderers.contacts || renderContacts;
  const renderPythonNotesFn = renderers.pythonNotes || renderPythonNotes;
  const renderNoteWindowFn = renderers.noteWindow || renderNoteWindow;
  const renderScratchpadFn = renderers.scratchpad || renderScratchpad;
  const openPuzzleDialogFn = opts.openPuzzleDialog || openPuzzleDialog;
  let progress = opts.progress || loadProgressFn();
  // Session Shown_Thought_Ids for the Thoughts_Window (R6.7). Never saved here (R7.12).
  let thoughtIds = [];
  try {
    thoughtIds = cleanThoughtIds(progress && progress.shownThoughtIds);
  } catch {
    // A broken session object starts with no thoughts.
  }
  let runnerInstance = opts.runner || null;
  function getRunner() {
    if (!runnerInstance) {
      runnerInstance = new PythonRunner();
      runnerInstance.start().catch(() => {});
    }
    return runnerInstance;
  }
  let destroyed = false;

  // Calls an optional quest hook. No-op when missing or after destroy();
  // a throwing listener cannot break the Desktop.
  function fireHook(name, ...args) {
    if (destroyed) return;
    const fn = opts[name];
    if (typeof fn !== 'function') return;
    try {
      fn(...args);
    } catch {
      // Listener failures are ignored.
    }
  }

  let shownReported = false;

  // Reports the Desktop_Shown_Event once per Desktop, then shows the
  // Countdown when the player is between Chapters 5 and 6 (R8.2).
  function markShown() {
    if (destroyed || shownReported) return;
    shownReported = true;
    fireHook('onDesktopShown');
    startCountdown();
  }

  // Injected clock as a Date; a fresh Date when `now` is missing or throws.
  function clock() {
    try {
      if (typeof opts.now === 'function') {
        const value = opts.now();
        if (value instanceof Date) return value;
        if (typeof value === 'number' && Number.isFinite(value)) return new Date(value);
      }
    } catch {
      // Fall back to the real clock.
    }
    return new Date();
  }

  // ---- Countdown owner (R8) -------------------------------------------------

  let countdown = null; // the one Countdown controller, while shown
  let countdownStarted = false; // at most one Countdown per Desktop (R8.10)

  // Countdown subscriptions; defaults read the real page and guard a fake DOM.
  const calmChangeSource =
    typeof opts.onCalmModeChange === 'function' ? opts.onCalmModeChange : onCalmModeChange;
  const hiddenSource =
    typeof opts.isHidden === 'function' ? opts.isHidden : () => doc.visibilityState === 'hidden';
  const visibilitySource =
    typeof opts.onVisibilityChange === 'function' ? opts.onVisibilityChange : (fn) => {
      if (typeof doc.addEventListener !== 'function') return () => {};
      const handler = () => fn(doc.visibilityState === 'hidden');
      doc.addEventListener('visibilitychange', handler);
      return () => {
        if (typeof doc.removeEventListener === 'function') {
          doc.removeEventListener('visibilitychange', handler);
        }
      };
    };

  // Starts the Countdown at 10:00, only at Chapter_Level 5 and once per Desktop.
  function startCountdown() {
    if (destroyed || countdownStarted || countdown) return;
    if (chapterLevel(progress) !== 5) return;
    countdownStarted = true;
    try {
      countdown = createCountdownClock({
        taskbar,
        announce,
        now: () => clock().getTime(),
        isCalm,
        onCalmModeChange: calmChangeSource,
        isHidden: hiddenSource,
        onVisibilityChange: visibilitySource,
        dialogOpen: !!activeDialog,
        onEnded: () => fireHook('onCountdownEnded'),
      });
    } catch {
      countdown = null; // cosmetic: the Desktop works without it
    }
  }

  // Stops the Countdown, removes its display, and drops it (R8.12).
  // `method` is 'destroy' for Desktop teardown and "Reset game" (R8.13).
  function stopCountdown(method = 'stop') {
    const current = countdown;
    countdown = null;
    if (!current) return;
    try {
      current[method]();
    } catch {
      // Already stopped.
    }
  }

  // Pauses or resumes the Countdown for a Desktop_Dialog (R8.6).
  function setCountdownDialog(open) {
    if (!countdown) return;
    try {
      countdown.setDialogOpen(open);
    } catch {
      // Cosmetic only.
    }
  }

  // Runs a Success_Flow step by name. Only the Countdown steps exist.
  function runFlowStep(step) {
    if (step === 'startCountdown') startCountdown();
    else if (step === 'stopCountdown') stopCountdown();
  }

  const getScreen =
    typeof opts.screen === 'function'
      ? opts.screen
      : () => ({
          width: (view && view.innerWidth) || 1280,
          height: (view && view.innerHeight) || 720,
        });

  // ---- DOM skeleton ------------------------------------------------------

  const element = doc.createElement('section');
  element.className = 'desktop-root';
  element.setAttribute('aria-label', 'Desktop');

  // Everything inside `desk` becomes inert while a modal dialog is open.
  const desk = doc.createElement('div');
  desk.className = 'desktop';

  const wallpaper = doc.createElement('div');
  wallpaper.className = 'desktop__wallpaper';

  const dim = doc.createElement('div');
  dim.className = 'desktop__dim';
  dim.setAttribute('aria-hidden', 'true');

  const iconsEl = doc.createElement('div');
  iconsEl.className = 'desktop__icons';
  iconsEl.setAttribute('role', 'listbox');
  iconsEl.setAttribute('aria-label', 'Desktop icons');

  const windowsLayer = doc.createElement('div');
  windowsLayer.className = 'desktop__windows';

  const toastHost = doc.createElement('div');
  toastHost.className = 'desktop__toasts';

  const dialogLayer = doc.createElement('div');
  dialogLayer.id = 'dialog-layer';

  desk.append(wallpaper, dim, iconsEl, windowsLayer);
  element.append(desk, dialogLayer);
  root.append(element);

  // ---- Icon grid ---------------------------------------------------------

  const icons = DESKTOP_ICONS.map((app, index) => {
    const el = doc.createElement('div');
    el.className = 'desktop-icon';
    el.setAttribute('role', 'option');
    el.setAttribute('aria-selected', 'false');
    el.setAttribute('aria-label', app.label);
    el.tabIndex = index === 0 ? 0 : -1;
    el.dataset.appId = app.id;
    const glyph = doc.createElement('span');
    glyph.className = 'desktop-icon__glyph';
    glyph.setAttribute('aria-hidden', 'true');
    fillAppIcon(glyph, app, doc);
    const label = doc.createElement('span');
    label.className = 'desktop-icon__label';
    label.setAttribute('aria-hidden', 'true');
    label.textContent = app.label;
    el.append(glyph, label);
    iconsEl.append(el);
    return el;
  });

  let selected = -1; // -1: nothing selected
  let roving = 0; // the one icon with tabindex 0

  function setRoving(index) {
    roving = index;
    icons.forEach((el, i) => {
      el.tabIndex = i === index ? 0 : -1;
    });
  }

  function select(index, { focus = false } = {}) {
    selected = index;
    icons.forEach((el, i) => el.setAttribute('aria-selected', String(i === index)));
    if (index >= 0) {
      setRoving(index);
      if (focus) icons[index].focus();
    }
  }

  function focusIconGrid() {
    const target = icons[roving] || icons[0];
    if (target && typeof target.focus === 'function') target.focus();
  }

  function currentRows() {
    const height = iconsEl.clientHeight || getScreen().height - TASKBAR_PX - 16;
    return gridRows(height, ICON_CELL_PX);
  }

  function updateRows() {
    iconsEl.style.setProperty('--icon-rows', String(currentRows()));
  }
  updateRows();
  const onViewResize = () => updateRows();
  if (view && typeof view.addEventListener === 'function') {
    view.addEventListener('resize', onViewResize);
  }

  icons.forEach((el, index) => {
    el.addEventListener('click', () => select(index));
    el.addEventListener('dblclick', () => {
      select(index);
      openApp(DESKTOP_ICONS[index].id);
    });
  });

  iconsEl.addEventListener('keydown', (e) => {
    const index = icons.indexOf(e.target);
    if (index < 0) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      select(index);
      openApp(DESKTOP_ICONS[index].id);
      return;
    }
    if (e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      select(index);
      return;
    }
    const next = moveIndex(index, e.key, { count: icons.length, rows: currentRows() });
    if (next >= 0 && next !== index) {
      e.preventDefault();
      select(next, { focus: true });
    } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault(); // stop at the edges without scrolling the page
    }
  });

  // Background click clears the selection.
  element.addEventListener('click', (e) => {
    const t = e.target;
    if (t === wallpaper || t === dim || t === iconsEl || t === windowsLayer || t === desk) {
      select(-1);
    }
  });

  // ---- Taskbar, window manager, start menu --------------------------------

  let wm = null;
  let startMenu = null;

  const taskbar = createTaskbar({
    doc,
    apps: DESKTOP_ICONS.map((a) => ({ id: a.id, label: a.label, icon: a.glyph, svgIcon: a.svgIcon })),
    onApp: (id) => openApp(id),
    onTaskClick: (id) => {
      startMenu?.close({ restoreFocus: false });
      wm.taskbarClick(id);
    },
  });
  desk.append(taskbar.el);

  wm = createWindowManager({
    layer: windowsLayer,
    taskbar,
    screen: getScreen,
    announce,
    doc,
    inertRoot: desk,
    focusFallback: focusIconGrid,
  });

  startMenu = createStartMenu({
    parent: desk,
    startButton: taskbar.startButton,
    files: listFiles(progress),
    onOpenApp: (id) => openApp(id),
    onOpenFile: (id) => openFile(id),
    // "Reset game" removes the Countdown and ends any ending before the reset
    // continues, so a later choice or timer does nothing (R8.13, R12.10).
    onReset: (...args) => {
      stopCountdown('destroy');
      ending('destroy');
      closePythonNotesWindows(); // no Python Notes window or state survives (R11.5)
      if (typeof opts.onReset === 'function') opts.onReset(...args);
    },
    doc,
  });

  desk.append(toastHost);

  // ---- Apps --------------------------------------------------------------

  const views = new Map(); // window id -> { update?, destroy? }

  // Normalizes a renderer result into a wm cleanup function and tracks `update`.
  function mountRenderer(id, fn, contentEl, ctx) {
    const result = fn(contentEl, ctx);
    if (typeof result === 'function') return result;
    if (result && typeof result === 'object') {
      views.set(id, result);
      return () => {
        views.delete(id);
        if (typeof result.destroy === 'function') result.destroy();
      };
    }
    return undefined;
  }

  function idOf(arg) {
    return typeof arg === 'string' ? arg : arg && typeof arg === 'object' ? arg.id : undefined;
  }

  function isWindowOpen(id) {
    const state = wm.getState();
    return !!(state && state.windows && state.windows[id]);
  }

  function openApp(appId) {
    const cfg = APP_CONFIG[appId];
    if (!cfg || destroyed) return;
    // No Notes_Folder_Window opens while a Desktop_Dialog is open (R7.1).
    if (appId === 'pythonNotes' && desktopDialogOpen()) return;
    startMenu.close({ restoreFocus: false });
    const wasOpen = isWindowOpen(cfg.id);
    openAppWindow(appId, cfg);
    // Only a newly opened window counts (R3.3); re-focusing does not.
    if (!wasOpen && isWindowOpen(cfg.id)) fireHook('onAppOpened', appId);
  }

  function openAppWindow(appId, cfg) {
    wm.open({
      id: cfg.id,
      title: cfg.title,
      // Only the Notes_Folder_Window gets a size; other apps keep the default.
      ...(appId === 'pythonNotes' ? PYTHON_NOTES_WINDOW_SIZES.folder : {}),
      render: (contentEl) => {
        if (appId === 'pythonNotes') return mountPythonNotes(contentEl);
        if (appId === 'notes') {
          renderNotesFn(contentEl, { lines: [EMPTY_TEXT.notes], handwriting: false, doc });
          return undefined;
        }
        if (appId === 'recycle') {
          const view = renderRecycleFn(contentEl, {
            files: [],
            emptyText: EMPTY_TEXT.recycle,
            onOpen: () => {},
            announce,
            doc,
          });
          if (view && typeof view === 'object') {
            // The Recycle Bin stays empty; ignore file-state refreshes.
            views.set(cfg.id, { update() {}, destroy: view.destroy });
            return () => {
              views.delete(cfg.id);
              if (typeof view.destroy === 'function') view.destroy();
            };
          }
          return typeof view === 'function' ? view : undefined;
        }
        // The File_Explorer lists the nine Explorer_Files (R1.13, R6.4).
        return mountRenderer(cfg.id, renderExplorerFn, contentEl, {
          files: listExplorerFiles(progress),
          onOpen: (file) => openFile(idOf(file)),
          announce,
          doc,
        });
      },
    });
  }

  // ---- Python Notes --------------------------------------------------------

  let notesFolder = null; // Notes_Folder_Window controller while the window is open

  // Renders the Notes_Folder_Window from the Session_Progress. A throwing
  // renderer leaves an empty window and the Desktop working (R11.6).
  // Rows open notes through the same paths as openFile (R3.9, R3.10).
  function mountPythonNotes(contentEl) {
    let folder = null;
    try {
      folder = renderPythonNotesFn(contentEl, {
        progress,
        onOpenNote: (fileName) => openNote(fileName),
        onLockedNote: (fileName, rowEl) => openNote(fileName, rowEl),
        announce,
        doc,
      });
    } catch {
      return undefined;
    }
    if (!folder || typeof folder !== 'object') return undefined;
    notesFolder = folder;
    return () => {
      if (notesFolder === folder) notesFolder = null;
      try {
        if (typeof folder.destroy === 'function') folder.destroy();
      } catch {
        // A bad cleanup must not break the Desktop.
      }
    };
  }

  // Updates the open Notes_Folder_Window rows in place (R3.12). Display only.
  function updateNotesFolder() {
    try {
      if (notesFolder && typeof notesFolder.update === 'function') notesFolder.update(progress);
    } catch {
      // A throwing folder must not break the Desktop (R11.6).
    }
  }

  // Opens a Note by its Note_File_Name with the current Session_Progress:
  // the Note_Window when unlocked, the Not_Available_Dialog when locked.
  // Opens nothing while a Desktop_Dialog is open (R7.1). Returns the result
  // openFile reports, or null for an id that is not a Note_File_Name.
  function openNote(fileName, opener) {
    const note = getNote(fileName);
    if (!note) return null;
    const status = noteStatus(note, progress);
    const result = { kind: 'note', fileId: note.fileName, status };
    if (destroyed || desktopDialogOpen()) return result;
    if (status === 'unlocked') openNoteWindow(note);
    else openNoteUnavailableDialog(note.fileName, opener);
    return result;
  }

  // Opens the Note_Window, or focuses it when already open (R3.9, R5.8).
  function openNoteWindow(note) {
    try {
      wm.open({
        id: `note:${note.fileName}`,
        title: note.fileName,
        ...PYTHON_NOTES_WINDOW_SIZES.note,
        render: (contentEl) => {
          try {
            renderNoteWindowFn(contentEl, {
              note,
              onTryIt: () => tryNoteExample(note),
              announce,
              doc,
            });
          } catch {
            // A throwing renderer leaves an empty window (R11.6).
          }
          return undefined;
        },
      });
    } catch {
      // The Desktop keeps working (R11.6).
    }
  }

  // ---- Scratchpad (one window, opened by a Note's "Try it") -----------------

  const SCRATCHPAD_WINDOW = Object.freeze({ id: 'app:scratchpad', title: 'Scratchpad' });
  let scratchpad = null; // Scratchpad controller while its window is open

  // Any Desktop_Dialog, including the Ending_B_Screen (R7.1, R7.2).
  function desktopDialogOpen() {
    return Boolean(activeDialog || endingB);
  }

  // The Desktop noteKeystroke for the Code_Box; a throwing one is ignored (R11.6).
  function scratchpadKeystroke() {
    if (typeof opts.noteKeystroke !== 'function') return;
    try {
      opts.noteKeystroke();
    } catch {
      // The Scratchpad keeps working.
    }
  }

  // Renders the Scratchpad on the shared runner (R6.16). A throwing renderer
  // leaves an empty window and the Desktop working (R11.6).
  function mountScratchpad(contentEl) {
    let pad = null;
    try {
      pad = renderScratchpadFn(contentEl, {
        runner: getRunner(),
        noteKeystroke: scratchpadKeystroke,
        announce,
        isDialogOpen: desktopDialogOpen,
        doc,
      });
    } catch {
      return undefined;
    }
    if (!pad || typeof pad !== 'object') return undefined;
    scratchpad = pad;
    // Closing drops the controller and its text; dispose makes late results stale (R6.15).
    return () => {
      if (scratchpad === pad) scratchpad = null;
      try {
        if (typeof pad.dispose === 'function') pad.dispose();
      } catch {
        // A bad cleanup must not break the Desktop.
      }
    };
  }

  // The example code of a Note as one Code_Box text.
  function exampleCodeText(note) {
    try {
      return Array.isArray(note.exampleCode) ? note.exampleCode.join('\n') : '';
    } catch {
      return '';
    }
  }

  // "Try it": opens or focuses the one Scratchpad, sets the example code,
  // and focuses the Code_Box (R5.6, R5.7, R6.2). Changes nothing while a
  // Desktop_Dialog is open (R7.1).
  function tryNoteExample(note) {
    if (destroyed || desktopDialogOpen()) return;
    const code = exampleCodeText(note);
    try {
      // wm.open focuses the window when it is already open.
      wm.open({
        id: SCRATCHPAD_WINDOW.id,
        title: SCRATCHPAD_WINDOW.title,
        ...PYTHON_NOTES_WINDOW_SIZES.scratchpad,
        render: (contentEl) => mountScratchpad(contentEl),
      });
    } catch {
      // The Desktop keeps working (R11.6).
    }
    const pad = scratchpad;
    if (!pad) return;
    try {
      if (typeof pad.setCode === 'function') pad.setCode(code);
      if (typeof pad.focusCodeBox === 'function') pad.focusCodeBox();
    } catch {
      // A throwing Scratchpad leaves the other windows working (R11.6).
    }
  }

  // True for the Notes_Folder_Window, a Note_Window, or the Scratchpad.
  function isPythonNotesWindow(id) {
    return id === APP_CONFIG.pythonNotes.id || id === SCRATCHPAD_WINDOW.id ||
      (typeof id === 'string' && id.startsWith('note:'));
  }

  // Closes every Python Notes window, so no Python Notes state is kept (R11.5).
  function closePythonNotesWindows() {
    let ids = [];
    try {
      ids = Object.keys(wm.getState().windows || {}).filter(isPythonNotesWindow);
    } catch {
      ids = [];
    }
    for (const id of ids) {
      try {
        wm.close(id);
      } catch {
        // Keep closing the rest.
      }
    }
    disposeScratchpad();
    notesFolder = null;
  }

  // Makes every later Run_Result stale and drops the controller (R11.5).
  function disposeScratchpad() {
    const pad = scratchpad;
    scratchpad = null;
    if (!pad) return;
    try {
      if (typeof pad.dispose === 'function') pad.dispose();
    } catch {
      // Already disposed or broken; nothing else to drop.
    }
  }

  // The Not_Available_Dialog for a locked Note on the shared Unlock_Dialog
  // (R3.10). It starts no puzzle; on close focus returns to `opener` (R3.11).
  function openNoteUnavailableDialog(fileName, opener) {
    const returnTo = opener || doc.activeElement;
    const content = doc.createElement('div');
    const p = doc.createElement('p');
    p.className = 'unlock-dialog__message';
    p.textContent = `${fileName} is not available yet.`;
    const pre = doc.createElement('p');
    pre.className = 'unlock-dialog__prerequisite';
    pre.textContent = LOCKED_TEXT;
    const closeBtn = doc.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'unlock-dialog__close';
    closeBtn.textContent = 'Close';
    closeBtn.addEventListener('click', closeActiveDialog);
    content.append(p, pre, closeBtn);
    let dialog = null;
    try {
      dialog = openUnlockDialog(dialogLayer, {
        title: 'Not available yet',
        content,
        initialFocus: closeBtn,
        onEscape: closeActiveDialog,
        fallbackFocus: focusIconGrid,
        doc,
      });
    } catch {
      return; // no dialog opened, so nothing to track
    }
    activeDialog = { close: () => dialog.close(), opener: returnTo };
    wm.setInert(true);
    reportDialogOpen(activeDialog);
  }

  // ---- File opening and dialogs --------------------------------------------

  let activeDialog = null; // { close() }

  function closeActiveDialog() {
    const current = activeDialog;
    if (!current) return;
    activeDialog = null;
    wm.setInert(false);
    current.close();
    setCountdownDialog(false);
    // Exactly once per dialog, and only if its open was reported.
    if (current.openReported) fireHook('onDialogClose');
    const opener = current.opener;
    if (opener && opener !== doc.body && opener.isConnected !== false && typeof opener.focus === 'function') {
      opener.focus();
    }
    if (!opener || doc.activeElement !== opener) focusIconGrid();
    // The Ending_Choice_Dialog closed some other way: tell the reducer (R12.4).
    if (current.endingChoice && endingState.phase === 'choice') ending('cancel');
  }

  // Lines for a Notes window: built from the clock at open time, or fixed.
  function notesLines(content) {
    if (!content) return [];
    if (typeof content.build !== 'function') return content.lines;
    try {
      return content.build(clock());
    } catch {
      return [];
    }
  }

  function openNotesWindow(route) {
    const content = ownValue(NOTES_CONTENT, route.fileId);
    const ctx = {
      lines: notesLines(content),
      handwriting: !!(content && content.handwriting),
      doc,
    };
    // Only the focusable reward files pass the keyboard-scroll options.
    if (content && content.focusable) {
      ctx.focusable = true;
      ctx.label = content.label;
    }
    wm.open({
      id: `file:${route.fileId}`,
      title: route.fileId,
      render: (contentEl) => {
        renderNotesFn(contentEl, ctx);
        return undefined;
      },
    });
  }

  // The Contacts_Window for contacts.zip (R7.3, R7.9).
  function openContactsWindow() {
    wm.open({
      id: 'file:contacts.zip',
      title: 'contacts.zip',
      render: (contentEl) => {
        renderContactsFn(contentEl, { cards: CONTACT_CARDS, doc });
        return undefined;
      },
    });
  }

  // ---- Thoughts_Window (thoughts.txt, R6) ------------------------------------

  const THOUGHTS_WINDOW_ID = `file:${THOUGHTS_FILE.id}`;
  // The open Thoughts_Window: { contentEl, article, count }. Kept outside `views`,
  // so file-state refreshes never call update() on it.
  let thoughtsView = null;

  // One line per shown Thought, or the single empty-state line (R6.7, R6.8).
  function thoughtLines(ids) {
    const texts = thoughtTexts(ids);
    return texts.length > 0 ? texts : [THOUGHTS_EMPTY_TEXT];
  }

  // Renders the Thoughts_Window content in the Thought_Voice and keeps the article.
  function renderThoughts(contentEl) {
    const article = renderNotesFn(contentEl, {
      lines: thoughtLines(thoughtIds),
      handwriting: false,
      focusable: true,
      label: THOUGHTS_FILE.id,
      thought: true,
      doc,
    });
    const usable = !!(article && typeof article === 'object' && typeof article.append === 'function');
    thoughtsView = { contentEl, article: usable ? article : null, count: thoughtIds.length };
  }

  // Opens the Thoughts_Window, or focuses it when already open (R6.6).
  function openThoughtsWindow() {
    wm.open({
      id: THOUGHTS_WINDOW_ID,
      title: THOUGHTS_FILE.id,
      render: (contentEl) => {
        renderThoughts(contentEl);
        return () => {
          if (thoughtsView && thoughtsView.contentEl === contentEl) thoughtsView = null;
        };
      },
    });
  }

  // A plain line paragraph, like the Notes_Renderer makes.
  function thoughtLineEl(text) {
    const p = doc.createElement('p');
    p.className = 'notes-article__line';
    p.textContent = text;
    return p;
  }

  // Appends the lines after the first `from` ids; removes "Nothing yet." first (R6.9).
  function appendThoughtLines(article, from) {
    if (thoughtIds.length <= from) return; // nothing new
    if (from === 0) {
      for (const p of Array.from(article.querySelectorAll('p'))) p.remove();
    }
    for (const text of thoughtTexts(thoughtIds.slice(from))) article.append(thoughtLineEl(text));
  }

  // Replaces every line of the open article in place, so focus stays where it is.
  function rerenderThoughtLines(article) {
    for (const p of Array.from(article.querySelectorAll('p'))) p.remove();
    for (const text of thoughtLines(thoughtIds)) article.append(thoughtLineEl(text));
  }

  // New session Shown_Thought_Ids from the Thought_Bubble. Never saves (R7.12)
  // and never moves focus (R6.9).
  function setShownThoughtIds(ids) {
    if (destroyed || !Array.isArray(ids)) return;
    const previous = thoughtIds;
    const next = cleanThoughtIds(ids);
    thoughtIds = next;
    // Plain copy, so an unusual session object is never replaced with defaults.
    progress = { ...progress, shownThoughtIds: [...next] };
    const current = thoughtsView;
    if (!current) return;
    const isPrefix = previous.length <= next.length && previous.every((id, i) => next[i] === id);
    try {
      if (!current.article) renderThoughts(current.contentEl);
      else if (isPrefix) appendThoughtLines(current.article, current.count);
      else rerenderThoughtLines(current.article);
      if (thoughtsView) thoughtsView.count = next.length;
    } catch {
      // Display only; the session list is already updated.
    }
  }

  // Opens (or focuses) an unlocked file's window by its catalog `opens` value.
  function openRewardWindow(fileId) {
    const opens = opensFor(fileId);
    if (opens === 'notes') openNotesWindow({ fileId });
    else if (opens === 'contacts') openContactsWindow();
  }

  function openUnavailableDialog(route) {
    const opener = doc.activeElement;
    const content = doc.createElement('div');
    const p = doc.createElement('p');
    p.className = 'unlock-dialog__message';
    p.textContent = `${route.fileId || 'This file'} is not available yet.`;
    const closeBtn = doc.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'unlock-dialog__close';
    closeBtn.textContent = 'Close';
    closeBtn.addEventListener('click', closeActiveDialog);
    content.append(p);
    // Prerequisite_Line names the file to solve first (R2.2-R2.4); others keep the Phase 2 DOM.
    const line = prerequisiteLine(route.fileId);
    if (typeof line === 'string') {
      const pre = doc.createElement('p');
      pre.className = 'unlock-dialog__prerequisite';
      pre.textContent = line;
      content.append(pre);
    }
    content.append(closeBtn);
    const dialog = openUnlockDialog(dialogLayer, {
      title: 'Not available yet',
      content,
      initialFocus: closeBtn,
      onEscape: closeActiveDialog,
      fallbackFocus: focusIconGrid,
      doc,
    });
    activeDialog = { close: () => dialog.close(), opener };
    wm.setInert(true);
    reportDialogOpen(activeDialog);
  }

  // Fires onDialogOpen and marks the dialog so its close is reported too.
  function reportDialogOpen(entry) {
    if (destroyed || !entry) return;
    entry.openReported = true;
    fireHook('onDialogOpen');
    setCountdownDialog(true);
  }

  // ---- Success flows (Chapters 1 to 6) -------------------------------------

  const SUCCESS_BREAK_MS = 900; // Lock_Break_Animation length
  const SUCCESS_STATIC_MS = 500; // static "unlocked" state hold
  const timers = new Set();

  function later(fn, ms) {
    const t = setTimeout(() => {
      timers.delete(t);
      fn();
    }, ms);
    timers.add(t);
  }

  function prefersReducedMotion() {
    try {
      return !!(view && typeof view.matchMedia === 'function' &&
        view.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
      return false;
    }
  }

  function isCalm() {
    const cl = doc.documentElement && doc.documentElement.classList;
    return !!(progress && progress.calmMode === true) ||
      !!(cl && typeof cl.contains === 'function' && cl.contains('calm-mode'));
  }

  function createPadlock() {
    const svgNs = 'http://www.w3.org/2000/svg';
    const mk = (tag, cls, attrs = {}) => {
      const el = typeof doc.createElementNS === 'function'
        ? doc.createElementNS(svgNs, tag)
        : doc.createElement(tag);
      if (cls) el.setAttribute('class', cls);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      return el;
    };
    const svg = mk('svg', 'puzzle__padlock', {
      viewBox: '0 0 64 64', width: '64', height: '64', 'aria-hidden': 'true', focusable: 'false',
    });
    svg.append(
      mk('path', 'puzzle__padlock-shackle', { d: 'M20 28 V20 a12 12 0 0 1 24 0 V28' }),
      mk('rect', 'puzzle__padlock-half puzzle__padlock-half--left', { x: '12', y: '28', width: '20', height: '28' }),
      mk('rect', 'puzzle__padlock-half puzzle__padlock-half--right', { x: '32', y: '28', width: '20', height: '28' }),
    );
    return svg;
  }

  // Plays the lock animation inside the dialog. Returns the delay (ms) before closing.
  function playLockBreak(handle) {
    const reduced = isCalm() || prefersReducedMotion();
    try {
      const body = handle && handle.dialog && handle.dialog.body;
      if (body) {
        const padlock = createPadlock();
        padlock.setAttribute('class', `puzzle__padlock ${reduced ? 'is-unlocked' : 'is-breaking'}`);
        if (typeof body.prepend === 'function') body.prepend(padlock);
        else body.appendChild(padlock);
      }
    } catch {
      // Cosmetic only; the unlock continues without it.
    }
    return reduced ? SUCCESS_STATIC_MS : SUCCESS_BREAK_MS;
  }

  // Latest stored progress; the session copy when loading throws.
  function loadLatest() {
    try {
      return loadProgressFn();
    } catch {
      return progress;
    }
  }

  // The one Desktop save path. Updates the session copy first (a failing save
  // must not re-lock anything this session), then merges the owned fields onto
  // the latest stored progress so other modules' newer fields are kept.
  // Does nothing after destroy(), so a late save cannot undo a Reset.
  function persist(patch) {
    if (destroyed) return;
    progress = mergeProgress(progress, patch);
    try {
      saveProgressFn(mergeProgress(loadLatest(), pick(progress, DESKTOP_FIELDS)));
    } catch {
      // Storage blocked: stay unlocked for the session.
    }
  }

  // Calls an optional scare request by option name (none when `name` is null).
  function requestScare(name) {
    if (typeof name !== 'string' || typeof opts[name] !== 'function') return;
    try {
      opts[name]();
    } catch {
      // Optional atmosphere; ignore failures.
    }
  }

  function playChime() {
    try {
      const chime = (opts.playSuccessChime || playSuccessChime)();
      if (chime && typeof chime.catch === 'function') chime.catch(() => {});
    } catch {
      // Audio is optional.
    }
  }

  // Shared Success_Flow for every chapter (R8). Chapter 1 keeps its steps and order.
  function handleSolved({ route, stdout, handle, definition }) {
    if (destroyed) return; // a late Python run after Reset or teardown (R8.9)
    const flow = ownValue(SOLVE_FLOWS, definition && definition.id);
    if (!flow) return;
    // 1. Session copy first, then exactly one save (R4.1, R7.1).
    persist({ [flow.completeKey]: true });
    // Chapter 6 stops the Countdown right after the save (R8.12).
    runFlowStep(flow.onSolve);
    // 2. Animation and chime. The Puzzle_Dialog already showed and announced
    // definition.successText (connectRunner), so it is not announced again here.
    const delay = playLockBreak(handle);
    playChime();
    refreshFileStates();
    if (typeof opts.onSolved === 'function') {
      opts.onSolved({ route, stdout, handle, api: desktopApi() });
    }
    // 3. After the animation (<= 1.2 s) close the dialog and open the reward.
    later(() => {
      if (destroyed) return;
      closeActiveDialog();
      openRewardWindow(flow.rewardFileId);
      // Only Success_Flows report these openings (R3.4, R8.5 to R8.7).
      if (definition.id === 'chapter1') fireHook('onDiaryOpenedAfterSolve');
      else fireHook('onFileOpenedAfterSolve', flow.rewardFileId);
      refreshFileStates();
      // 4. Scare only once the reward window is open; Chapters 3, 4, and 6 have none.
      requestScare(flow.scare);
      // 5. Chapter 5 starts the Countdown right after its scare request (R8.1).
      runFlowStep(flow.afterReward);
    }, delay);
  }

  function openPuzzle(route) {
    const definition = puzzleFor(route.puzzleId);
    if (!definition) {
      openUnavailableDialog(route);
      return;
    }
    const opener = doc.activeElement;
    const handle = openPuzzleDialogFn({
      parent: dialogLayer,
      definition,
      runner: getRunner(),
      noteKeystroke: typeof opts.noteKeystroke === 'function' ? opts.noteKeystroke : undefined,
      announce,
      load: () => progress,
      // Only the Desktop-owned fields; drops stale calmMode and tutorialComplete.
      save: (next) => persist(pick(next, DESKTOP_FIELDS)),
      onSolved: ({ stdout }) => {
        handleSolved({ route, stdout, handle, definition });
      },
      onCancel: closeActiveDialog,
      fallbackFocus: focusIconGrid,
      doc,
    });
    activeDialog = { close: () => handle.close(), opener };
    wm.setInert(true);
    reportDialogOpen(activeDialog);
  }

  // ---- Ending (send_evidence.exe, R12 to R14) ------------------------------

  const MIRA_WINDOW_ID = `file:${MIRA_TITLE}`;
  const CREDITS_WINDOW_ID = 'ending:credits';
  let endingState = createEndingState();
  const endingTimers = new Set(); // typing and ending timers, cleared by cancelAll
  let typingTimer = null;
  let messageToken = 0; // only the newest Mira_Message_Window reports its close
  let endingB = null; // { el, trap } while the Ending_B_Screen is shown

  // Sends one event to the ending reducer and runs its effects in order.
  // After destroy() only the 'destroy' event gets through.
  function ending(type, payload = {}) {
    if (destroyed && type !== 'destroy') return;
    const result = reduceEnding(endingState, { ...payload, type });
    endingState = result.state;
    for (const effect of result.effects) runEndingEffect(effect);
  }

  function runEndingEffect(effect) {
    if (destroyed && effect.type !== 'cancelAll') return;
    switch (effect.type) {
      case 'openChoice': openEndingChoice(); break;
      case 'closeChoice': if (activeDialog && activeDialog.endingChoice) closeActiveDialog(); break;
      case 'save': persist({ endingChosen: effect.choice }); break;
      case 'reportChoice': fireHook('onEndingChosen', effect.choice); break;
      case 'openMessage': openMiraMessage(effect.instant === true); break;
      case 'stopTyping': stopTyping(); break;
      case 'schedule': endingLater(() => ending('timer', { name: effect.name }), effect.ms); break;
      case 'openCredits': openCreditsWindow(); break;
      case 'showSignIn': showSignIn(effect.silent === true); break;
      case 'showEndingB': showEndingB(effect.fade === true); break;
      case 'removeEndingB': removeEndingB({ report: true }); break;
      case 'cancelAll': cancelEnding(); break;
      default: break;
    }
  }

  // setTimeout tracked in endingTimers; returns the handle.
  function endingLater(fn, ms) {
    const t = setTimeout(() => {
      endingTimers.delete(t);
      fn();
    }, ms);
    endingTimers.add(t);
    return t;
  }

  // The Ending_Choice_Dialog through the shared Unlock_Dialog, no puzzle (R12.1 to R12.3).
  function openEndingChoice() {
    const opener = doc.activeElement;
    const content = doc.createElement('div');
    const p = doc.createElement('p');
    p.className = 'unlock-dialog__message';
    p.textContent = CHOICE_MESSAGE;
    const makeChoice = (label, choice) => {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'unlock-dialog__choice';
      btn.textContent = label;
      // Calm_Mode or Reduced_Motion is read once, at choice time.
      btn.addEventListener('click', () => {
        ending('choose', { choice, reduced: isCalm() || prefersReducedMotion() });
      });
      return btn;
    };
    const sendBtn = makeChoice(CHOICE_SEND, 'A');
    const closeBtn = makeChoice(CHOICE_CLOSE, 'B');
    content.append(p, sendBtn, closeBtn);
    const dialog = openUnlockDialog(dialogLayer, {
      title: CHOICE_TITLE,
      content,
      initialFocus: sendBtn,
      onEscape: () => ending('cancel'),
      fallbackFocus: focusIconGrid,
      doc,
    });
    activeDialog = { close: () => dialog.close(), opener, endingChoice: true };
    wm.setInert(true);
    reportDialogOpen(activeDialog);
  }

  // First <p> of a rendered Notes article, or null for a custom renderer.
  function firstParagraph(article) {
    if (!article || typeof article !== 'object') return null;
    if (typeof article.querySelector === 'function') return article.querySelector('p');
    return (article.children && article.children[0]) || null;
  }

  // The Mira_Message_Window (R13.1 to R13.5). Typing only sets textContent:
  // no key events and no noteKeystroke, so it is no player keystroke (R13.5).
  function openMiraMessage(instant) {
    stopTyping();
    const token = ++messageToken;
    // A window left open from an earlier Ending_A closes first, silently.
    if (isWindowOpen(MIRA_WINDOW_ID)) wm.close(MIRA_WINDOW_ID);
    let paragraph = null;
    wm.open({
      id: MIRA_WINDOW_ID,
      title: MIRA_TITLE,
      render: (contentEl) => {
        const article = renderNotesFn(contentEl, {
          lines: [instant ? MIRA_MESSAGE : ''],
          handwriting: false,
          focusable: true,
          label: MIRA_TITLE,
          doc,
        });
        paragraph = firstParagraph(article);
        // Closing the window early stops the typing; the credits still follow (R13.8).
        return () => {
          if (token === messageToken) ending('messageClosed');
        };
      },
    });
    // One announcement of the full message, never single characters (R13.4).
    announce(MIRA_MESSAGE);
    if (!instant) typeNext(paragraph, 1, token);
  }

  // Shows one more character every TYPE_INTERVAL_MS, then reports typingDone (R13.2).
  function typeNext(paragraph, count, token) {
    typingTimer = endingLater(() => {
      typingTimer = null;
      if (token !== messageToken) return;
      if (paragraph) paragraph.textContent = typedPrefix(MIRA_MESSAGE, count);
      if (count >= MIRA_MESSAGE.length) ending('typingDone');
      else typeNext(paragraph, count + 1, token);
    }, TYPE_INTERVAL_MS);
  }

  function stopTyping() {
    if (typingTimer === null) return;
    clearTimeout(typingTimer);
    endingTimers.delete(typingTimer);
    typingTimer = null;
  }

  // The Credits_Window with the game title from boot.js (R13.6, R13.7).
  function openCreditsWindow() {
    wm.open({
      id: CREDITS_WINDOW_ID,
      title: CREDITS_TITLE,
      render: (contentEl) => {
        renderNotesFn(contentEl, {
          lines: creditsLines(GAME_TITLE),
          handwriting: false,
          focusable: true,
          label: CREDITS_TITLE,
          doc,
        });
        return undefined;
      },
    });
  }

  // The Sign_In_Toast is optional and must not break the ending (R14.1, R14.10).
  function showSignIn(silent) {
    if (typeof opts.showSignInToast !== 'function') return;
    try {
      opts.showSignInToast({ silent });
    } catch {
      // Optional atmosphere; the Ending_B_Screen still follows.
    }
  }

  // The Ending_B_Screen (R14.3 to R14.6). It sits in the desktop root, outside
  // the inert subtree and above the Taskbar.
  function showEndingB(fade) {
    if (endingB) return;
    const el = doc.createElement('div');
    el.className = fade ? 'ending-b ending-b--fade' : 'ending-b';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'ending-b-time');
    const time = doc.createElement('p');
    time.id = 'ending-b-time';
    time.className = 'ending-b__time';
    time.textContent = ENDING_B_TIME;
    const date = doc.createElement('p');
    date.className = 'ending-b__date';
    date.textContent = ENDING_B_DATE;
    const retry = doc.createElement('button');
    retry.type = 'button';
    retry.className = 'ending-b__retry';
    retry.textContent = 'Try again';
    retry.addEventListener('click', () => ending('tryAgain'));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') ending('tryAgain');
    });
    el.append(time, date, retry);
    element.append(el);
    endingB = { el, trap: createFocusTrap(el, { doc }) };
    wm.setInert(true);
    if (typeof retry.focus === 'function') retry.focus();
    fireHook('onDialogOpen');
    setCountdownDialog(true);
  }

  // Removes the Ending_B_Screen. With `report`, also gives the Desktop back (R14.7).
  function removeEndingB({ report }) {
    const current = endingB;
    if (!current) return;
    endingB = null;
    try {
      current.trap.release();
    } catch {
      // Already released.
    }
    current.el.remove();
    wm.setInert(false);
    if (!report) return;
    setCountdownDialog(false);
    fireHook('onDialogClose');
    focusIconGrid();
  }

  // Clears every typing and ending timer and removes the screen without callbacks.
  function cancelEnding() {
    typingTimer = null;
    for (const t of endingTimers) clearTimeout(t);
    endingTimers.clear();
    messageToken += 1; // an open message window no longer reports its close
    removeEndingB({ report: false });
  }

  function desktopApi() {
    return {
      wm,
      dialogLayer,
      announce,
      getProgress: () => progress,
      refreshFileStates,
      closeDialog: closeActiveDialog,
      openFile,
    };
  }

  function openFile(fileId) {
    if (destroyed) return null;
    startMenu.close({ restoreFocus: false });
    // thoughts.txt is never locked and never goes through routeOpen (R6.6, R6.10).
    if (fileId === THOUGHTS_FILE.id) {
      if (!activeDialog) openThoughtsWindow();
      return { kind: 'thoughts', fileId: THOUGHTS_FILE.id };
    }
    // Note_File_Names never go through routeOpen either (R5.8 to R5.10).
    const noteResult = openNote(fileId);
    if (noteResult) return noteResult;
    const route = routeOpen(fileId, progress);
    if (activeDialog) return route;
    if (route.kind === 'notes' || route.kind === 'contacts') openRewardWindow(route.fileId);
    else if (route.kind === 'puzzle') openPuzzle(route);
    else if (route.kind === 'ending') ending('open'); // R1.9, R12.1
    else openUnavailableDialog(route);
    return route;
  }

  function refreshFileStates(nextProgress) {
    if (destroyed) return;
    if (nextProgress && typeof nextProgress === 'object') progress = nextProgress;
    // The Start_Menu keeps the four Early_Files; the File_Explorer gets all nine (R6.4, R6.5).
    startMenu.update(listFiles(progress));
    const explorerFiles = listExplorerFiles(progress);
    for (const v of views.values()) {
      if (v && typeof v.update === 'function') v.update(explorerFiles);
    }
    updateNotesFolder(); // an open Notes_Folder_Window updates in place (R3.12)
  }
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    for (const t of timers) clearTimeout(t);
    timers.clear();
    // cancelAll before wm.destroy(), so window cleanups cause no effects (R13.9, R14.9).
    ending('destroy');
    stopCountdown('destroy'); // before wm.destroy() (R8.13)
    if (view && typeof view.removeEventListener === 'function') {
      view.removeEventListener('resize', onViewResize);
    }
    startMenu.destroy();
    wm.destroy(); // window cleanups dispose the Scratchpad
    taskbar.destroy();
    views.clear();
    thoughtsView = null;
    notesFolder = null; // keep no Python Notes state (R11.5)
    disposeScratchpad(); // later Run_Results stay ignored (R11.5)
    element.remove();
  }

  // Sets tutorialComplete in the Session_Progress only. Never saves (the
  // Success_Transition saves), fires no hook, moves no focus. No-op after destroy.
  function markTutorialComplete() {
    if (destroyed) return;
    try {
      progress = isCurrentProgress(progress)
        ? mergeProgress(progress, { tutorialComplete: true })
        : { ...progress, tutorialComplete: true }; // plain copy, like setShownThoughtIds
    } catch {
      return; // a hostile session object: keep it as it is
    }
    updateNotesFolder(); // 01_print.txt turns unlocked in place (R3.12)
  }

  return {
    element,
    destroy,
    wm,
    openApp,
    openFile,
    refreshFileStates,
    markShown,
    getProgress: () => progress,
    setShownThoughtIds,
    markTutorialComplete,
    // Hosts for later tasks (atmosphere toast, dialogs, focus).
    dimEl: dim,
    toastHost,
    thoughtHost: desk, // parent of the Thought_Bubble (installed by main.js)
    dialogLayer,
    focusIconGrid,
  };
}
