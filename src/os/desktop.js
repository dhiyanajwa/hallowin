// Desktop shell: wallpaper, icon grid, windows layer, taskbar, start menu,
// toast host, dim overlay, and the #dialog-layer (outside the inert subtree).
//
// mountDesktop(root, opts) -> { element, destroy, wm, openApp, openFile, refreshFileStates }
//
// opts (all optional):
//   progress     in-memory progress object (default loadProgress())
//   announce     (text) => void (default: shared live region when present)
//   screen       () => ({ width, height }) (default: window size)
//   onReset      called after a confirmed "Reset game" (Start_Menu footer)
//   renderers    overrides for { explorer, notes, recycle } (default: real apps)
//   runner, loadProgress, saveProgress, noteKeystroke, openPuzzleDialog: injectable deps
//   onSolved     ({ route, stdout, handle, api }) => void. Stub hook until task 12.
//   doc          document (default globalThis.document)
import { createWindowManager } from './windowManager.js';
import { createTaskbar } from './taskbar.js';
import { createStartMenu, PINNED_APPS } from './startMenu.js';
import { moveIndex, gridRows } from './iconGrid.js';
import { listFiles, routeOpen } from '../game/files.js';
import { loadProgress, saveProgress } from '../game/progress.js';
import { NOTE_LINES, renderNotes } from '../apps/notes.js';
import { renderExplorer, renderRecycleBin } from '../apps/explorer.js';
import { CHAPTER1_PUZZLE, DIARY_LINES } from '../chapters/chapter1.js';
import { openPuzzleDialog } from '../game/puzzleDialog.js';
import { openUnlockDialog } from '../game/unlockDialog.js';
import { playSuccessChime } from '../game/chime.js';
import { PythonRunner } from '../game/pythonRunner.js';

export const DESKTOP_ICONS = PINNED_APPS;
export const ICON_CELL_PX = 104; // 96px icon + 8px gap
export const TASKBAR_PX = 48;

const APP_CONFIG = Object.freeze({
  explorer: { id: 'app:explorer', title: 'File Explorer' },
  notes: { id: 'app:notes', title: 'Notes' },
  recycle: { id: 'app:recycle', title: 'Recycle Bin' },
});

const EMPTY_TEXT = Object.freeze({
  notes: 'Nothing here yet.',
  recycle: 'Recycle Bin is empty.',
});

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
  const openPuzzleDialogFn = opts.openPuzzleDialog || openPuzzleDialog;
  let progress = opts.progress || loadProgressFn();
  let runnerInstance = opts.runner || null;
  function getRunner() {
    if (!runnerInstance) {
      runnerInstance = new PythonRunner();
      runnerInstance.start().catch(() => {});
    }
    return runnerInstance;
  }
  let destroyed = false;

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
    glyph.textContent = app.glyph;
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
    apps: DESKTOP_ICONS.map((a) => ({ id: a.id, label: a.label, icon: a.glyph })),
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
    onReset: opts.onReset,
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

  function openApp(appId) {
    const cfg = APP_CONFIG[appId];
    if (!cfg || destroyed) return;
    startMenu.close({ restoreFocus: false });
    wm.open({
      id: cfg.id,
      title: cfg.title,
      render: (contentEl) => {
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
        return mountRenderer(cfg.id, renderExplorerFn, contentEl, {
          files: listFiles(progress),
          onOpen: (file) => openFile(idOf(file)),
          announce,
          doc,
        });
      },
    });
  }

  // ---- File opening and dialogs --------------------------------------------

  let activeDialog = null; // { close() }

  function closeActiveDialog() {
    const current = activeDialog;
    if (!current) return;
    activeDialog = null;
    wm.setInert(false);
    current.close();
    const opener = current.opener;
    if (opener && opener !== doc.body && opener.isConnected !== false && typeof opener.focus === 'function') {
      opener.focus();
    }
    if (!opener || doc.activeElement !== opener) focusIconGrid();
  }

  function openNotesWindow(route) {
    const isNote = route.fileId === 'note.txt';
    const lines = isNote ? NOTE_LINES : route.fileId === 'mira_diary.txt' ? DIARY_LINES : [];
    const windowId = `file:${route.fileId}`;
    wm.open({
      id: windowId,
      title: route.fileId,
      render: (contentEl) => {
        renderNotesFn(contentEl, { lines, handwriting: isNote, doc });
        return undefined;
      },
    });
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
    content.append(p, closeBtn);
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
  }

  // ---- Chapter 1 success flow ---------------------------------------------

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

  function handleSolved({ route, stdout, handle, definition }) {
    // 1. In-memory first: a failing save must not re-lock the file this session.
    progress = { ...progress, chapter1Complete: true };
    try {
      saveProgressFn(progress);
    } catch {
      // Storage blocked: stay unlocked for the session.
    }
    // 2. Animation and chime. The Puzzle_Dialog already showed and announced
    // definition.successText (connectRunner), so it is not announced again here.
    const delay = playLockBreak(handle);
    try {
      const chime = (opts.playSuccessChime || playSuccessChime)();
      if (chime && typeof chime.catch === 'function') chime.catch(() => {});
    } catch {
      // Audio is optional.
    }
    refreshFileStates();
    if (typeof opts.onSolved === 'function') {
      opts.onSolved({ route, stdout, handle, api: desktopApi() });
    }
    // 3. After the animation (<= 1.2 s) close the dialog and open the diary.
    later(() => {
      if (destroyed) return;
      closeActiveDialog();
      openNotesWindow({ fileId: 'mira_diary.txt' });
      refreshFileStates();
      // 4. Scare only once the diary window is open (R13.1).
      if (typeof opts.requestWallpaperScare === 'function') {
        try {
          opts.requestWallpaperScare();
        } catch {
          // Optional atmosphere; ignore failures.
        }
      }
    }, delay);
  }

  function openPuzzle(route) {
    const definition = route.puzzleId === CHAPTER1_PUZZLE.id ? CHAPTER1_PUZZLE : null;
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
      save: (next) => {
        progress = next; // in-memory first, then persist
        saveProgressFn(next);
      },
      onSolved: ({ stdout }) => {
        handleSolved({ route, stdout, handle, definition });
      },
      onCancel: closeActiveDialog,
      fallbackFocus: focusIconGrid,
      doc,
    });
    activeDialog = { close: () => handle.close(), opener };
    wm.setInert(true);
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
    const route = routeOpen(fileId, progress);
    if (activeDialog) return route;
    if (route.kind === 'notes') openNotesWindow(route);
    else if (route.kind === 'puzzle') openPuzzle(route);
    else openUnavailableDialog(route);
    return route;
  }

  function refreshFileStates(nextProgress) {
    if (destroyed) return;
    if (nextProgress && typeof nextProgress === 'object') progress = nextProgress;
    const files = listFiles(progress);
    startMenu.update(files);
    for (const v of views.values()) {
      if (v && typeof v.update === 'function') v.update(files);
    }
  }
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    for (const t of timers) clearTimeout(t);
    timers.clear();
    if (view && typeof view.removeEventListener === 'function') {
      view.removeEventListener('resize', onViewResize);
    }
    startMenu.destroy();
    wm.destroy();
    taskbar.destroy();
    views.clear();
    element.remove();
  }

  return {
    element,
    destroy,
    wm,
    openApp,
    openFile,
    refreshFileStates,
    // Hosts for later tasks (atmosphere toast, dialogs, focus).
    dimEl: dim,
    toastHost,
    dialogLayer,
    focusIconGrid,
  };
}
