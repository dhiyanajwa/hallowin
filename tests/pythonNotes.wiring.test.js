// Feature: hallowin-python-notes, wiring and integration of the Python Notes
// windows on the real Desktop (task 11.4).
// Runtime checks through the real mountDesktop on tests/fakeDom.js with a fake
// Python_Runner and mocked timers: onAppOpened("pythonNotes") and the Quest_Engine,
// unchanged Success_Flow hook lists, throwing renderers and callbacks,
// destroy() and "Reset game", the Window_Manager operations, Calm_Mode, and no
// sound. Static checks read source files as text: no new asset, module
// locations, visible strings, and the unchanged exports and imports of
// src/main.js, src/game/questEngine.js, src/os/questNotifier.js, src/game/files.js.
// **Validates: Requirements 7.3, 7.5, 7.7, 8.10, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8, 11.9, 11.10**
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mountDesktop } from "../src/os/desktop.js";
import { PINNED_APPS } from "../src/os/startMenu.js";
import { defaultProgress } from "../src/game/progress.js";
import { applyCalmMode } from "../src/os/controls.js";
import { createQuestState, reduce, step } from "../src/game/questEngine.js";
import { QUEST_CATALOG } from "../src/game/quests.js";
import { moveWindow, resizeWindow, STEP, TASKBAR_HEIGHT } from "../src/os/windowModel.js";
import { PYTHON_NOTES } from "../src/game/pythonNotesCatalog.js";
import { renderPythonNotes, renderNoteWindow } from "../src/apps/pythonNotes.js";
import { renderScratchpad } from "../src/apps/pythonEditor.js";
import { CHAPTER1_PUZZLE } from "../src/chapters/chapter1.js";
import { CHAPTER2_PUZZLE } from "../src/chapters/chapter2.js";
import { CHAPTER3_PUZZLE } from "../src/chapters/chapter3.js";
import { CHAPTER4_PUZZLE } from "../src/chapters/chapter4.js";
import { CHAPTER5_PUZZLE } from "../src/chapters/chapter5.js";
import { CHAPTER6_PUZZLE } from "../src/chapters/chapter6.js";
import { makeDoc, keyEvent } from "./fakeDom.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (file) => readFileSync(path.join(ROOT, file), "utf8");

const FOLDER_ID = "app:pythonNotes";
const SCRATCHPAD_ID = "app:scratchpad";
const NOTE1 = "01_print.txt";
const NOTE1_ID = `note:${NOTE1}`;
const PN_IDS = [FOLDER_ID, NOTE1_ID, SCRATCHPAD_ID];
const SCREEN = Object.freeze({ width: 1280, height: 720 });

const FLAGS = [1, 2, 3, 4, 5, 6].map((n) => `chapter${n}Complete`);

// Progress at Chapter_Level 0 to 6, with the tutorial done unless `tutorial` is false.
function progressAt(level, { tutorial = true, ...extra } = {}) {
  const p = { ...defaultProgress(), tutorialComplete: tutorial };
  FLAGS.forEach((key, i) => (p[key] = level >= i + 1));
  return { ...p, ...extra };
}

// Every callback option the Desktop may call during these tests.
const HOOKS = [
  "onDesktopShown",
  "onAppOpened",
  "onDiaryOpenedAfterSolve",
  "onFileOpenedAfterSolve",
  "onDialogOpen",
  "onDialogClose",
  "onCountdownEnded",
  "onEndingChosen",
  "requestWallpaperScare",
  "requestCorvinMessage",
  "requestCorvinSecond",
];
const SCARES = ["requestWallpaperScare", "requestCorvinMessage", "requestCorvinSecond"];

// Runner whose next run() outcome is set per test. `{ deferred: true }`
// returns a pending promise; `runner.pending` holds its resolve functions.
function makeRunner() {
  return {
    status: "ready",
    onStatusChange: null,
    calls: [],
    pending: [],
    next: { stdout: "" },
    run(code) {
      this.calls.push(code);
      const n = this.next;
      if (n.deferred) return new Promise((res) => this.pending.push(res));
      return n.reject ? Promise.reject(n.reject) : Promise.resolve(n);
    },
    restart: () => Promise.resolve(),
  };
}

// Mounts the real Desktop on a fake DOM with a fake store. Every hook logs
// [name, ...args]; `throwing` makes every hook and noteKeystroke throw.
function fixture({ progress = progressAt(0), renderers, throwing = false, extra = {} } = {}) {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  const root = doc.createElement("div");
  const log = [];
  const announced = [];
  const saves = [];
  const counts = { chimes: 0, keystrokes: 0, resets: 0 };
  const hooks = {};
  for (const name of HOOKS) {
    hooks[name] = (...args) => {
      log.push([name, ...args]);
      if (throwing) throw new Error(`${name} failed`);
    };
  }
  let stored = structuredClone(progress);
  const runner = makeRunner();
  const desktop = mountDesktop(root, {
    doc,
    progress: structuredClone(progress),
    runner,
    loadProgress: () => structuredClone(stored),
    saveProgress: (p) => {
      saves.push(p);
      stored = structuredClone(p);
    },
    announce: (text) => announced.push(text),
    playSuccessChime: () => {
      counts.chimes += 1;
    },
    noteKeystroke: () => {
      counts.keystrokes += 1;
      if (throwing) throw new Error("noteKeystroke failed");
    },
    onReset: () => {
      counts.resets += 1;
    },
    screen: () => SCREEN,
    ...(renderers ? { renderers } : {}),
    ...hooks,
    ...extra,
  });
  return { doc, root, desktop, runner, log, announced, saves, counts };
}

// Runs `fn` with mocked timers and always tears the Desktop down.
const withDesktop = (opts, fn) => async () => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const f = fixture(opts);
  try {
    await fn(f);
  } finally {
    f.desktop.destroy();
    applyCalmMode(false);
    mock.timers.reset();
  }
};

const cls = (name) => (e) => (e.className || "").split(/\s+/).includes(name);
const byClass = (f, name) => f.desktop.dialogLayer.find(cls(name));
const dialogCount = (f) => f.desktop.dialogLayer.querySelectorAll(".unlock-dialog").length;
const windowIds = (f) => Object.keys(f.desktop.wm.getState().windows);
const pnWindowIds = (f) => windowIds(f).filter((id) => PN_IDS.includes(id) || id.startsWith("note:"));
const windowEl = (f, id) => f.desktop.element.querySelector(`div.window[data-window-id="${id}"]`);
const taskButtons = (f, id) =>
  f.desktop.element.querySelectorAll(`button.taskbar__task[data-window-id="${id}"]`);
const names = (f) => f.log.map(([name]) => name);
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

// The Scratchpad parts inside its window.
function scratch(f) {
  const win = windowEl(f, SCRATCHPAD_ID);
  assert.ok(win, "the Scratchpad window is open");
  return {
    codeBox: win.querySelector("textarea.scratchpad__code-box"),
    run: win.querySelector("button.scratchpad__run"),
    output: win.querySelector("pre.scratchpad__output"),
  };
}

// Clicks "Try it" in an open Note_Window.
function tryIt(f, fileName = NOTE1) {
  const win = windowEl(f, `note:${fileName}`);
  assert.ok(win, `the Note_Window of ${fileName} is open`);
  win.querySelector("button.python-note__try").dispatch("click");
}

// Opens the Notes_Folder_Window, the 01_print.txt Note_Window, and the Scratchpad.
function openAllPythonNotes(f) {
  f.desktop.openApp("pythonNotes");
  f.desktop.openFile(NOTE1);
  tryIt(f);
  for (const id of PN_IDS) assert.ok(windowIds(f).includes(id), `${id} is open`);
}

// ---- onAppOpened("pythonNotes") and the Quest_Engine (R11.3) -----------------

test(
  'onAppOpened("pythonNotes") fires once per new folder open, never on a re-focus, a Note, or the Scratchpad',
  withDesktop({}, (f) => {
    f.desktop.openApp("pythonNotes");
    assert.deepEqual(f.log, [["onAppOpened", "pythonNotes"]]);

    // Re-focus from each entry point while the window is open.
    f.desktop.openApp("pythonNotes");
    f.desktop.element.querySelector('button.taskbar__app[data-app-id="pythonNotes"]').dispatch("click");
    f.desktop.element.querySelector('div.desktop-icon[data-app-id="pythonNotes"]').dispatch("dblclick");
    f.desktop.element.querySelector('button.start-menu__app[data-app-id="pythonNotes"]').dispatch("click");
    assert.equal(windowIds(f).filter((id) => id === FOLDER_ID).length, 1);

    // A Note_Window and the Scratchpad report no app open.
    f.desktop.openFile(NOTE1);
    tryIt(f);
    assert.deepEqual(f.log, [["onAppOpened", "pythonNotes"]]);

    // A new open after a close counts again.
    f.desktop.wm.close(FOLDER_ID);
    f.desktop.openApp("pythonNotes");
    assert.deepEqual(f.log, [["onAppOpened", "pythonNotes"], ["onAppOpened", "pythonNotes"]]);
  })
);

test('the Quest_Engine queues nothing for appOpened "pythonNotes" at any Chapter_Level', () => {
  assert.ok(
    !QUEST_CATALOG.some((def) => def.trigger.type === "appOpened" && def.trigger.appId === "pythonNotes"),
    "no Quest_Definition has an appOpened trigger for pythonNotes"
  );
  const progresses = [defaultProgress()];
  for (let level = 0; level <= 6; level++) progresses.push(progressAt(level), progressAt(level, { tutorial: false }));
  for (const progress of progresses) {
    const ctx = { now: 0, progress, typing: false };
    const state = createQuestState({ now: 0 });
    const next = reduce(state, { type: "appOpened", appId: "pythonNotes" }, ctx);
    assert.deepEqual(next.queue, state.queue);
    assert.equal(next.visibleId, state.visibleId);
    const result = step(state, { type: "appOpened", appId: "pythonNotes" }, ctx);
    assert.equal(result.showId, null);
    assert.deepEqual(result.state.queue, []);
  }
  // Control: the same event for the File_Explorer does queue its quest.
  const ctx = { now: 0, progress: defaultProgress(), typing: false };
  const explorer = reduce(createQuestState({ now: 0 }), { type: "appOpened", appId: "explorer" }, ctx);
  assert.ok(explorer.queue.length > 0 || explorer.visibleId !== null);
});

// ---- Success_Flows fire the same hook list with Python Notes open (R11.1, R11.2) ----

const SOLVES = [
  { puzzle: CHAPTER1_PUZZLE, level: 0, fileId: "mira_diary.txt",
    expected: ["onDialogOpen", "onDialogClose", "onDiaryOpenedAfterSolve", "requestWallpaperScare"] },
  { puzzle: CHAPTER2_PUZZLE, level: 1, fileId: "messages.db",
    expected: ["onDialogOpen", "onDialogClose", "onFileOpenedAfterSolve", "requestCorvinMessage"] },
  { puzzle: CHAPTER3_PUZZLE, level: 2, fileId: "contacts.zip",
    expected: ["onDialogOpen", "onDialogClose", "onFileOpenedAfterSolve"] },
  { puzzle: CHAPTER4_PUZZLE, level: 3, fileId: "Private/",
    expected: ["onDialogOpen", "onDialogClose", "onFileOpenedAfterSolve"] },
  { puzzle: CHAPTER5_PUZZLE, level: 4, fileId: "door_log.csv",
    expected: ["onDialogOpen", "onDialogClose", "onFileOpenedAfterSolve", "requestCorvinSecond"] },
  { puzzle: CHAPTER6_PUZZLE, level: 5, fileId: "trace.exe",
    expected: ["onDialogOpen", "onDialogClose", "onFileOpenedAfterSolve"] },
];

// Solves one chapter puzzle, optionally with every Python Notes window open
// first. Returns the hooks, saves, chime count, and other windows of the solve.
async function runSolve(c, withNotes) {
  let out = null;
  await withDesktop({ progress: progressAt(c.level) }, async (f) => {
    if (withNotes) {
      openAllPythonNotes(f);
      f.log.length = 0;
    }
    f.desktop.openFile(c.fileId);
    f.runner.next = { stdout: `${c.puzzle.expectedOutput}\n` };
    byClass(f, "puzzle__run").dispatch("click");
    await flush();
    mock.timers.tick(1200);
    mock.timers.tick(10000);
    out = {
      log: f.log.map((e) => [...e]),
      saves: f.saves,
      chimes: f.counts.chimes,
      others: windowIds(f).filter((id) => !pnWindowIds(f).includes(id)),
      notesOpen: withNotes ? PN_IDS.every((id) => windowIds(f).includes(id)) : null,
      dialogs: dialogCount(f),
    };
  })();
  return out;
}

for (const c of SOLVES) {
  test(`${c.puzzle.id}: the Success_Flow with Python Notes open fires the pinned hook list`, async () => {
    const before = await runSolve(c, false);
    const after = await runSolve(c, true);
    assert.deepEqual(before.log.map(([n]) => n), c.expected, "baseline matches the pinned list");
    assert.deepEqual(after.log.map(([n]) => n), c.expected, "same hooks with Python Notes open");
    assert.deepEqual(after.log, before.log, "same hook arguments");
    assert.equal(after.saves.length, 1);
    assert.deepEqual(after.saves, before.saves, "the same one save");
    assert.equal(after.chimes, 1);
    assert.deepEqual(after.others, before.others, "the same reward window");
    assert.ok(after.others.includes(`file:${c.fileId}`));
    assert.equal(after.notesOpen, true, "the Python Notes windows stay open");
    assert.equal(after.dialogs, 0);
  });
}

// ---- Throwing renderers and callbacks (R11.6) ---------------------------------

// Checks that the Desktop still opens and closes other windows.
function assertDesktopWorks(f) {
  f.desktop.openApp("explorer");
  assert.ok(windowIds(f).includes("app:explorer"));
  f.desktop.openFile("note.txt");
  assert.ok(windowIds(f).includes("file:note.txt"));
  f.desktop.wm.close("file:note.txt");
  assert.ok(!windowIds(f).includes("file:note.txt"));
  assert.ok(windowIds(f).includes("app:explorer"));
}

const boom = () => {
  throw new Error("renderer failed");
};

test(
  "a throwing Notes_Folder_Window renderer leaves the Desktop and other windows working",
  withDesktop({ renderers: { pythonNotes: boom } }, async (f) => {
    f.desktop.openApp("notes");
    assert.doesNotThrow(() => f.desktop.openApp("pythonNotes"));
    assert.ok(windowIds(f).includes("app:notes"));
    assertDesktopWorks(f);
    // Notes still open through openFile, and "Try it" still runs code.
    f.desktop.openFile(NOTE1);
    tryIt(f);
    f.runner.next = { stdout: "hi\n" };
    scratch(f).run.dispatch("click");
    await flush();
    assert.equal(scratch(f).output.textContent, "hi\n");
    assert.doesNotThrow(() => f.desktop.wm.close(FOLDER_ID));
  })
);

test(
  "a throwing Note_Window renderer leaves the Desktop and other windows working",
  withDesktop({ renderers: { noteWindow: boom } }, (f) => {
    f.desktop.openApp("pythonNotes");
    assert.doesNotThrow(() => f.desktop.openFile(NOTE1));
    assert.ok(windowIds(f).includes(FOLDER_ID));
    assertDesktopWorks(f);
    assert.doesNotThrow(() => f.desktop.wm.close(NOTE1_ID));
    assert.ok(windowIds(f).includes(FOLDER_ID));
  })
);

test(
  "a throwing Scratchpad renderer leaves the Desktop and other windows working",
  withDesktop({ renderers: { scratchpad: boom } }, (f) => {
    f.desktop.openApp("pythonNotes");
    f.desktop.openFile(NOTE1);
    assert.doesNotThrow(() => tryIt(f));
    assert.doesNotThrow(() => tryIt(f));
    assert.ok(windowIds(f).includes(FOLDER_ID));
    assert.ok(windowIds(f).includes(NOTE1_ID));
    assertDesktopWorks(f);
  })
);

// Controllers whose every method throws.
const hostileFolder = (contentEl) => ({
  element: contentEl,
  update: boom,
  focusRow: boom,
  destroy: boom,
});
const hostilePad = () => ({ setCode: boom, focusCodeBox: boom, dispose: boom });

test(
  "throwing controller methods leave a Success_Flow, closes, and other windows working",
  withDesktop({ renderers: { pythonNotes: hostileFolder, scratchpad: hostilePad } }, async (f) => {
    openAllPythonNotes(f);
    assert.doesNotThrow(() => tryIt(f));
    f.log.length = 0;
    // refreshFileStates calls the folder update during the solve.
    f.desktop.openFile("mira_diary.txt");
    f.runner.next = { stdout: `${CHAPTER1_PUZZLE.expectedOutput}\n` };
    byClass(f, "puzzle__run").dispatch("click");
    await flush();
    mock.timers.tick(1200);
    assert.deepEqual(names(f), SOLVES[0].expected);
    assert.equal(f.saves.length, 1);
    assert.ok(windowIds(f).includes("file:mira_diary.txt"));
    assert.doesNotThrow(() => f.desktop.markTutorialComplete());
    for (const id of PN_IDS) assert.doesNotThrow(() => f.desktop.wm.close(id));
    assert.deepEqual(pnWindowIds(f), []);
    assertDesktopWorks(f);
  })
);

test(
  "throwing hooks and noteKeystroke leave Python Notes and other windows working",
  withDesktop({ progress: progressAt(1), throwing: true }, async (f) => {
    assert.doesNotThrow(() => f.desktop.openApp("pythonNotes"));
    assert.deepEqual(f.log, [["onAppOpened", "pythonNotes"]]);

    // A locked row opens the Not_Available_Dialog; its hooks throw.
    const row = windowEl(f, FOLDER_ID).querySelector('div[data-file-name="04_lists.txt"]');
    row.dispatch("keydown", keyEvent("Enter"));
    assert.equal(dialogCount(f), 1);
    byClass(f, "unlock-dialog__close").dispatch("click");
    assert.equal(dialogCount(f), 0);

    // Typing in the Code_Box calls the throwing noteKeystroke; Ctrl+Enter still runs.
    f.desktop.openFile(NOTE1);
    tryIt(f);
    const pad = scratch(f);
    pad.codeBox.value = 'print("x")';
    pad.codeBox.dispatch("keydown", keyEvent("a"));
    f.runner.next = { stdout: "x\n" };
    pad.codeBox.dispatch("keydown", keyEvent("Enter", { ctrlKey: true }));
    await flush();
    assert.equal(f.counts.keystrokes, 2);
    assert.deepEqual(f.runner.calls, ['print("x")']);
    assert.equal(pad.output.textContent, "x\n");
    assertDesktopWorks(f);
    assert.deepEqual(names(f), ["onAppOpened", "onDialogOpen", "onDialogClose", "onAppOpened"]);
  })
);

// ---- destroy() and "Reset game" (R11.5) -----------------------------------------

// In-memory localStorage, so "Reset game" never touches a real store.
function stubStorage() {
  const had = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const store = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    writable: true,
    value: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
  });
  return () => {
    if (had) Object.defineProperty(globalThis, "localStorage", had);
    else delete globalThis.localStorage;
  };
}

// Opens every Python Notes window and starts a run that stays pending.
function startPendingRun(f) {
  openAllPythonNotes(f);
  f.runner.next = { deferred: true };
  const pad = scratch(f);
  pad.run.dispatch("click");
  assert.equal(f.runner.pending.length, 1);
  return pad;
}

test(
  "destroy() closes every Python Notes window and a later Run_Result changes nothing",
  withDesktop({}, async (f) => {
    const pad = startPendingRun(f);
    const outputBefore = pad.output.textContent;
    f.desktop.destroy();
    assert.deepEqual(windowIds(f), []);
    assert.equal(f.root.children.length, 0, "the Desktop element is removed");
    const announcedBefore = f.announced.length;
    const logBefore = f.log.length;

    f.runner.pending[0]({ stdout: "late\n" });
    await flush();
    if (typeof f.runner.onStatusChange === "function") f.runner.onStatusChange("loading");
    mock.timers.tick(10000);
    assert.equal(pad.output.textContent, outputBefore);
    assert.equal(f.announced.length, announcedBefore, "no announcement after destroy");

    // Nothing opens again after destroy.
    f.desktop.openApp("pythonNotes");
    f.desktop.openFile(NOTE1);
    assert.deepEqual(windowIds(f), []);
    assert.equal(f.log.length, logBefore);
  })
);

test('"Reset game" closes every Python Notes window, ignores a later Run_Result, and keeps no state', async () => {
  const restore = stubStorage();
  try {
    await withDesktop({}, async (f) => {
      f.desktop.openApp("explorer");
      const pad = startPendingRun(f);
      pad.codeBox.value = "edited";
      const announcedBefore = f.announced.length;

      f.desktop.element.querySelector(".reset-button").dispatch("click");
      f.desktop.element.querySelector(".reset-yes").dispatch("click");
      assert.equal(f.counts.resets, 1);
      assert.deepEqual(pnWindowIds(f), [], "no Python Notes window is left");
      assert.deepEqual(taskButtons(f, SCRATCHPAD_ID), []);

      f.runner.pending[0]({ stdout: "late\n" });
      await flush();
      if (typeof f.runner.onStatusChange === "function") f.runner.onStatusChange("loading");
      assert.equal(pad.output.textContent, "");
      const newTexts = f.announced.slice(announcedBefore);
      assert.ok(!newTexts.includes("late\n"), "the late result is not announced");
      assert.ok(!newTexts.includes("Loading Python..."), "the closed Scratchpad no longer listens");

      // A fresh open starts from the catalog, not from the old windows.
      f.desktop.openFile(NOTE1);
      tryIt(f);
      const fresh = scratch(f);
      assert.notEqual(fresh.codeBox, pad.codeBox);
      assert.equal(fresh.codeBox.value, PYTHON_NOTES[0].exampleCode.join("\n"));
      assert.equal(fresh.output.textContent, "");
      assert.equal(taskButtons(f, SCRATCHPAD_ID).length, 1);
    })();
  } finally {
    restore();
  }
});

// ---- Window_Manager operations and one Taskbar task button (R8.10) ---------------

const rectOf = (f, id) => {
  const w = f.desktop.wm.getState().windows[id];
  return { x: w.x, y: w.y, w: w.w, h: w.h };
};

// Moves, resizes, minimizes, restores, maximizes, and closes one window
// through its title bar, buttons, and Taskbar task button. Returns what changed.
function exerciseWindow(f, id) {
  const win = windowEl(f, id);
  assert.ok(win, `${id} has a window element`);
  assert.equal(taskButtons(f, id).length, 1, `${id} has one task button`);
  const titlebar = win.querySelector("div.window__titlebar");
  const press = (key, props = {}) => titlebar.dispatch("keydown", keyEvent(key, { target: titlebar, ...props }));

  // Move mode: one step right and down, through the model.
  const start = rectOf(f, id);
  const expectedMove = moveWindow(f.desktop.wm.getState(), id, STEP, STEP, SCREEN).windows[id];
  press("Enter");
  press("ArrowRight");
  press("ArrowDown");
  press("Enter");
  const moved = rectOf(f, id);
  assert.deepEqual(moved, { x: expectedMove.x, y: expectedMove.y, w: expectedMove.w, h: expectedMove.h });

  // Shift+arrows resize from the bottom-right corner.
  const expectedSize = resizeWindow(f.desktop.wm.getState(), id, "se", -STEP, -STEP, SCREEN).windows[id];
  press("Enter");
  press("ArrowLeft", { shiftKey: true });
  press("ArrowUp", { shiftKey: true });
  press("Enter");
  const resized = rectOf(f, id);
  assert.deepEqual(resized, { x: expectedSize.x, y: expectedSize.y, w: expectedSize.w, h: expectedSize.h });

  // Minimize, then restore from the Taskbar task button.
  win.querySelector("button.window__btn--minimize").dispatch("click");
  assert.equal(f.desktop.wm.getState().windows[id].minimized, true);
  assert.equal(taskButtons(f, id).length, 1);
  taskButtons(f, id)[0].dispatch("click");
  assert.equal(f.desktop.wm.getState().windows[id].minimized, false);
  assert.equal(f.desktop.wm.getState().focusedId, id);

  // Maximize to the Work_Area, then restore the earlier rect.
  win.querySelector("button.window__btn--maximize").dispatch("click");
  assert.equal(f.desktop.wm.getState().windows[id].maximized, true);
  assert.deepEqual(rectOf(f, id), { x: 0, y: 0, w: SCREEN.width, h: SCREEN.height - TASKBAR_HEIGHT });
  win.querySelector("button.window__btn--maximize").dispatch("click");
  assert.equal(f.desktop.wm.getState().windows[id].maximized, false);
  assert.deepEqual(rectOf(f, id), resized);
  assert.equal(taskButtons(f, id).length, 1);

  // Close removes the window and its task button.
  win.querySelector("button.window__btn--close").dispatch("click");
  assert.ok(!windowIds(f).includes(id));
  assert.equal(taskButtons(f, id).length, 0);
  assert.equal(windowEl(f, id), null);

  return {
    move: { dx: moved.x - start.x, dy: moved.y - start.y },
    size: { dw: resized.w - moved.w, dh: resized.h - moved.h },
  };
}

// Opens one window in a fresh Desktop: the Notes reference window or a Python Notes window.
const OPENERS = {
  "app:notes": (f) => f.desktop.openApp("notes"),
  [FOLDER_ID]: (f) => f.desktop.openApp("pythonNotes"),
  [NOTE1_ID]: (f) => f.desktop.openFile(NOTE1),
  [SCRATCHPAD_ID]: (f) => {
    f.desktop.openFile(NOTE1);
    tryIt(f);
    f.desktop.wm.close(NOTE1_ID);
  },
};

async function exerciseAlone(id) {
  let result = null;
  await withDesktop({}, (f) => {
    OPENERS[id](f);
    assert.deepEqual(windowIds(f), [id]);
    // Opening again focuses the one window and keeps one task button.
    OPENERS[id === SCRATCHPAD_ID ? NOTE1_ID : id](f);
    if (id === SCRATCHPAD_ID) {
      tryIt(f);
      f.desktop.wm.close(NOTE1_ID);
    }
    assert.deepEqual(windowIds(f), [id]);
    assert.equal(taskButtons(f, id).length, 1);
    result = exerciseWindow(f, id);
    assertDesktopWorks(f);
  })();
  return result;
}

test("each Python Notes window moves, resizes, minimizes, maximizes, and closes like the Notes window", async () => {
  const reference = await exerciseAlone("app:notes");
  assert.deepEqual(reference, { move: { dx: STEP, dy: STEP }, size: { dw: -STEP, dh: -STEP } });
  for (const id of PN_IDS) {
    assert.deepEqual(await exerciseAlone(id), reference, id);
  }
});

test(
  "with all three Python Notes windows open, each has exactly one task button",
  withDesktop({}, (f) => {
    openAllPythonNotes(f);
    tryIt(f); // a second "Try it" focuses the same Scratchpad
    f.desktop.openFile(NOTE1);
    f.desktop.openApp("pythonNotes");
    for (const id of PN_IDS) assert.equal(taskButtons(f, id).length, 1, id);
    assert.equal(f.desktop.element.querySelectorAll("button.taskbar__task").length, 3);
    for (const id of PN_IDS) exerciseWindow(f, id);
    assert.equal(f.desktop.element.querySelectorAll("button.taskbar__task").length, 0);
  })
);

// ---- Calm_Mode on and off give the same behavior (R7.5) ----------------------------

// A plain copy of an element tree: tag, classes, attributes, text, and state.
function treeOf(el) {
  return {
    tag: el.tagName,
    cls: el.className,
    attrs: { ...el.attributes },
    text: el.children.length === 0 ? el.textContent : null,
    value: el.value,
    tabIndex: el.tabIndex,
    hidden: el.hidden,
    disabled: el.disabled,
    children: el.children.map(treeOf),
  };
}

// The same player steps, with Calm_Mode on or off. Returns everything observable.
async function calmScenario(calm) {
  let out = null;
  applyCalmMode(calm);
  await withDesktop({ progress: progressAt(2, { calmMode: calm }) }, async (f) => {
    applyCalmMode(calm);
    f.desktop.openApp("pythonNotes");
    const rows = windowEl(f, FOLDER_ID).querySelectorAll('[role="option"]');
    rows[1].dispatch("click");
    rows[1].dispatch("keydown", keyEvent("ArrowDown"));
    rows[2].dispatch("keydown", keyEvent("Enter")); // 03_slicing.txt, unlocked
    rows[4].dispatch("dblclick"); // 05_loops.txt, locked
    const dialogText = byClass(f, "unlock-dialog__body").children[0].children.map((e) => e.textContent);
    byClass(f, "unlock-dialog__close").dispatch("click");
    f.desktop.openFile(NOTE1);
    tryIt(f);
    const pad = scratch(f);
    pad.codeBox.dispatch("keydown", keyEvent("p"));
    f.runner.next = { stdout: "Hello\n" };
    pad.run.dispatch("click");
    await flush();
    f.runner.next = { reject: { type: "error", message: "NameError: name 'x' is not defined" } };
    pad.codeBox.dispatch("keydown", keyEvent("Enter", { ctrlKey: true }));
    await flush();
    mock.timers.tick(5000);
    out = {
      windows: windowIds(f).map((id) => ({ id, ...f.desktop.wm.getState().windows[id] })),
      trees: pnWindowIds(f).map((id) => treeOf(windowEl(f, id).querySelector("div.window__content"))),
      dialogText,
      announced: [...f.announced],
      log: f.log.map((e) => [...e]),
      runs: [...f.runner.calls],
      keystrokes: f.counts.keystrokes,
      saves: f.saves.length,
      chimes: f.counts.chimes,
    };
  })();
  return out;
}

test("Calm_Mode on and off give the same Python Notes behavior", async () => {
  const off = await calmScenario(false);
  const on = await calmScenario(true);
  assert.deepEqual(on, off);
  // The scenario did real work and requested no scare.
  assert.deepEqual(off.windows.map((w) => w.id).sort(), [FOLDER_ID, NOTE1_ID, "note:03_slicing.txt", SCRATCHPAD_ID].sort());
  assert.equal(off.runs.length, 2);
  assert.equal(off.keystrokes, 2);
  assert.equal(off.saves, 0);
  for (const scare of SCARES) assert.ok(!off.log.some(([n]) => n === scare), `no ${scare}`);
  assert.deepEqual(off.dialogText, ["05_loops.txt is not available yet.", "Solve a puzzle to unlock.", "Close"]);
});

// ---- No sound and no scare request (R7.3, R7.7) -------------------------------------

const NEW_MODULES = ["src/game/pythonNotesCatalog.js", "src/apps/pythonNotes.js", "src/apps/pythonEditor.js"];

// Import specifiers of a module, resolved to repo-relative paths.
function importSpecifiers(file) {
  const src = read(file);
  const found = [];
  for (const m of src.matchAll(/^\s*(?:import|export)\s+[^'"]*?\s*from\s*['"]([^'"]+)['"]/gm)) found.push(m[1]);
  for (const m of src.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) found.push(m[1]);
  return found.map((s) => (s.startsWith(".") ? path.posix.normalize(path.posix.join(path.posix.dirname(file), s)) : s));
}

test("no Python Notes module references audio, a chime, or a sound file, or requests a scare", () => {
  const banned = [
    /AudioContext/, /\bnew\s+Audio\b/, /<audio/i, /\bplay(SuccessChime|NotifySound|Chime|Sound)\b/,
    /chime\.js/, /notifySound\.js/, /\.(mp3|wav|ogg|m4a|aac|flac)\b/i,
    /\bcanFire\b/, /\bfireScare\b/, /\bregisterScare\b/,
  ];
  for (const file of NEW_MODULES) {
    const src = read(file);
    for (const re of banned) assert.ok(!re.test(src), `${file} matches ${re}`);
    for (const spec of importSpecifiers(file)) {
      for (const forbidden of ["src/game/chime.js", "src/game/notifySound.js", "src/os/atmosphere.js", "src/game/scares.js"]) {
        assert.notEqual(spec, forbidden, `${file} imports ${forbidden}`);
      }
    }
  }
});

test("using every Python Notes window plays no sound and requests no scare", async () => {
  const realCtor = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
  const realWebkit = Object.getOwnPropertyDescriptor(globalThis, "webkitAudioContext");
  let constructed = 0;
  class SpyAudioContext {
    constructor() {
      constructed += 1;
    }
  }
  globalThis.AudioContext = SpyAudioContext;
  globalThis.webkitAudioContext = SpyAudioContext;
  try {
    await withDesktop({ progress: progressAt(0) }, async (f) => {
      openAllPythonNotes(f);
      const pad = scratch(f);
      pad.codeBox.dispatch("keydown", keyEvent("x"));
      for (const next of [
        { stdout: "Hello\n" },
        { stdout: "" },
        { reject: { type: "error", message: "SyntaxError: invalid syntax" } },
        { reject: { type: "timeout" } },
        { reject: { type: "output-overflow" } },
      ]) {
        f.runner.next = next;
        pad.run.dispatch("click");
        await flush();
      }
      f.runner.status = "loading";
      if (typeof f.runner.onStatusChange === "function") f.runner.onStatusChange("loading");
      f.runner.status = "ready";
      if (typeof f.runner.onStatusChange === "function") f.runner.onStatusChange("ready");
      f.desktop.openFile("07_functions.txt"); // locked: Not_Available_Dialog
      byClass(f, "unlock-dialog__close").dispatch("click");
      for (const id of PN_IDS) f.desktop.wm.close(id);
      mock.timers.tick(10000);
      assert.equal(f.runner.calls.length, 5);
      assert.equal(f.counts.chimes, 0, "no Success_Chime");
      assert.equal(constructed, 0, "no audio context");
      for (const scare of SCARES) assert.ok(!names(f).includes(scare), `no ${scare}`);

      // Control: a puzzle solve does reach the chime spy.
      f.desktop.openFile("mira_diary.txt");
      f.runner.next = { stdout: `${CHAPTER1_PUZZLE.expectedOutput}\n` };
      byClass(f, "puzzle__run").dispatch("click");
      await flush();
      assert.equal(f.counts.chimes, 1);
    })();
  } finally {
    if (realCtor) Object.defineProperty(globalThis, "AudioContext", realCtor);
    else delete globalThis.AudioContext;
    if (realWebkit) Object.defineProperty(globalThis, "webkitAudioContext", realWebkit);
    else delete globalThis.webkitAudioContext;
  }
});

// ---- Static: assets and module locations (R11.8, R11.9) -------------------------------

// Every file under `dir`, as repo-relative posix paths.
function listFilesUnder(dir) {
  const files = [];
  for (const entry of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) files.push(...listFilesUnder(rel));
    else if (entry.isFile()) files.push(rel);
  }
  return files.sort();
}

// Every file under assets/ before this feature.
const EXISTING_ASSETS = [
  "assets/fonts/.gitkeep",
  "assets/images/.gitkeep",
  "assets/images/hallowin-logo.svg",
  "assets/images/mira-avatar.svg",
  "assets/images/team-blank.svg",
  "assets/images/team-daniel.svg",
  "assets/images/team-iris.svg",
  "assets/images/team-tomas.svg",
  "assets/images/wallpaper.svg",
  "assets/sounds/.gitkeep",
];

test("no new file under assets/ and no Python Notes module names an asset or media file", () => {
  assert.deepEqual(listFilesUnder("assets"), EXISTING_ASSETS);
  for (const file of NEW_MODULES) {
    const src = read(file);
    assert.ok(!src.includes("assets/"), `${file} names an assets/ path`);
    assert.ok(!/\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf|mp3|wav|ogg)\b/i.test(src), `${file} names a media file`);
  }
});

test("the new modules sit in src/game/, src/apps/, and styles/", () => {
  for (const file of NEW_MODULES) assert.ok(existsSync(path.join(ROOT, file)), `${file} exists`);
  // Every Python Notes or Scratchpad file outside tests/ is in an allowed folder.
  const allowed = ["src/game", "src/apps", "styles"];
  const candidates = ["src", "styles"].flatMap(listFilesUnder)
    .filter((file) => /python[-_]?notes|python[-_]?editor|scratchpad/i.test(path.posix.basename(file)));
  for (const file of candidates) {
    assert.ok(allowed.includes(path.posix.dirname(file)), `${file} is outside ${allowed.join(", ")}`);
  }
  assert.deepEqual(
    candidates.filter((f) => f.endsWith(".js")).sort(),
    [...NEW_MODULES].sort(),
    "no other Python Notes module"
  );
  // The styles partial comes later (task 13.1); once it exists, main.css imports it.
  if (existsSync(path.join(ROOT, "styles/pythonNotes.css"))) {
    assert.match(read("styles/main.css"), /@import\s+(url\()?\s*['"]?\.?\/?pythonNotes\.css['"]?/);
  }
});

// ---- Static: new visible strings (R11.10) -----------------------------------------------

// Brand_Words: the list of tests/quests.test.js plus "notepad" (Glossary), and
// the one Microsoft notes product name a "Notes" app could be confused with.
const BRAND_WORDS = [
  "microsoft", "windows", "outlook", "edge", "cortana", "office",
  "teams", "bing", "xbox", "onedrive", "skype", "copilot", "msn", "notepad",
];
const EXTRA_PRODUCT_NAMES = ["onenote"];

// True when `word` appears as a whole word in `str`, ignoring case.
function hasWord(str, word) {
  return new RegExp(`\\b${word}\\b`, "i").test(str);
}

// Text, accessible names, and titles of every element in a tree.
function visibleTexts(el) {
  const out = [];
  for (const e of [el, ...el.descendants()]) {
    if (e.children.length === 0 && e.textContent) out.push(String(e.textContent));
    for (const attr of ["aria-label", "title", "placeholder", "alt"]) {
      const v = e.getAttribute(attr);
      if (v) out.push(v);
    }
  }
  return out;
}

// Renders every Python Notes view in every state and collects its strings.
function newVisibleStrings() {
  const strings = [];
  const doc = makeDoc();
  const host = () => {
    const el = doc.createElement("div");
    doc.body.appendChild(el);
    return el;
  };
  // Notes_Folder_Window: all locked, then all unlocked.
  for (const progress of [progressAt(0, { tutorial: false }), progressAt(6)]) {
    const el = host();
    renderPythonNotes(el, { progress, doc, announce: (t) => strings.push(t) });
    strings.push(...visibleTexts(el));
  }
  // Note_Windows.
  for (const note of PYTHON_NOTES) {
    const el = host();
    renderNoteWindow(el, { note, doc, onTryIt: () => {} });
    strings.push(...visibleTexts(el));
  }
  return { strings, doc, host };
}

async function scratchpadStrings(doc, host) {
  const strings = [];
  const el = host();
  const runner = makeRunner();
  runner.status = "loading";
  const pad = renderScratchpad(el, { runner, doc, announce: (t) => strings.push(t) });
  for (const status of ["loading", "ready", "running", "load-error", "ready"]) {
    runner.status = status;
    if (typeof runner.onStatusChange === "function") runner.onStatusChange(status);
    strings.push(...visibleTexts(el));
  }
  for (const next of [
    { stdout: "" },
    { stdout: "line\n".repeat(200) },
    { reject: { type: "error", message: "NameError" } },
    { reject: { type: "timeout" } },
    { reject: { type: "output-overflow" } },
  ]) {
    runner.next = next;
    el.querySelector("button.scratchpad__run").dispatch("click");
    await flush();
    strings.push(...visibleTexts(el));
  }
  pad.dispose();
  return strings;
}

test("the new visible strings contain no Brand_Words and the app is named Python Notes", async () => {
  const { strings, doc, host } = newVisibleStrings();
  strings.push(...(await scratchpadStrings(doc, host)));

  // Desktop strings: app entry, window titles, the Not_Available_Dialog, announcements.
  await withDesktop({ progress: progressAt(0) }, (f) => {
    openAllPythonNotes(f);
    for (const id of PN_IDS) strings.push(f.desktop.wm.getState().windows[id].title);
    for (const sel of [
      'div.desktop-icon[data-app-id="pythonNotes"]',
      'button.taskbar__app[data-app-id="pythonNotes"]',
      'button.start-menu__app[data-app-id="pythonNotes"]',
    ]) {
      strings.push(...visibleTexts(f.desktop.element.querySelector(sel)));
    }
    f.desktop.openFile("07_functions.txt");
    strings.push(...visibleTexts(f.desktop.dialogLayer));
    byClass(f, "unlock-dialog__close").dispatch("click");
    strings.push(...f.announced);
  })();

  assert.ok(strings.length > 50, "strings were collected");
  for (const str of strings) {
    assert.equal(typeof str, "string");
    for (const word of [...BRAND_WORDS, ...EXTRA_PRODUCT_NAMES]) {
      assert.ok(!hasWord(str, word), `"${word}" in "${str}"`);
    }
  }

  // The app says "Python Notes" everywhere it is named.
  const entry = PINNED_APPS.find((a) => a.id === "pythonNotes");
  assert.equal(entry.label, "Python Notes");
  await withDesktop({}, (f) => {
    f.desktop.openApp("pythonNotes");
    assert.equal(f.desktop.wm.getState().windows[FOLDER_ID].title, "Python Notes");
    const list = windowEl(f, FOLDER_ID).querySelector('div[role="listbox"]');
    assert.equal(list.getAttribute("aria-label"), "Python Notes");
    for (const sel of [
      'div.desktop-icon[data-app-id="pythonNotes"]',
      'button.taskbar__app[data-app-id="pythonNotes"]',
    ]) {
      assert.equal(f.desktop.element.querySelector(sel).getAttribute("aria-label"), "Python Notes", sel);
    }
    const startText = visibleTexts(f.desktop.element.querySelector('button.start-menu__app[data-app-id="pythonNotes"]'));
    assert.ok(startText.includes("Python Notes"), "the Start_Menu button says Python Notes");
    assert.ok(f.announced.includes("Python Notes opened"));
  })();
});

// ---- Static: unchanged exports and imports (R11.4, R11.7) --------------------------------

// Imports as [specifier, sorted bindings] and exported names, from line-start statements.
function moduleShape(file) {
  const src = read(file);
  const imports = [];
  for (const m of src.matchAll(/^\s*import\s+([^'"]*?)\s*from\s*['"]([^'"]+)['"]/gm)) {
    const bindings = m[1].replace(/[{}]/g, " ").split(",").map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
    imports.push([m[2], bindings.sort()]);
  }
  for (const m of src.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) imports.push([m[1], []]);
  const exports = [];
  for (const m of src.matchAll(/^\s*export\s+(?:async\s+)?(?:const|let|var|class|function\*?)\s*([\w$]+)/gm)) exports.push(m[1]);
  for (const m of src.matchAll(/^\s*export\s*\{([^}]*)\}/gm)) {
    exports.push(...m[1].split(",").map((s) => s.trim()).filter(Boolean));
  }
  if (/^\s*export\s+default\b/m.test(src)) exports.push("default");
  if (/^\s*export\s*\*/m.test(src)) exports.push("*");
  const dynamic = (src.match(/(?<![\w$.])import\s*\(/g) || []).length;
  return { imports, exports: exports.sort(), dynamic };
}

const EXPECTED_SHAPES = {
  "src/main.js": {
    imports: [
      ["./os/controls.js", ["initCalmMode", "isCalmMode", "mountControls", "onCalmModeChange", "unmountControls"]],
      ["./game/scares.js", ["createScareGate", "setScareGate"]],
      ["./game/pythonRunner.js", ["PythonRunner"]],
      ["./game/liveRegion.js", ["getSharedLiveRegion"]],
      ["./game/progress.js", ["loadProgress"]],
      ["./os/boot.js", ["showBootScreen"]],
      ["./os/lockscreen.js", ["mountLockScreen"]],
      ["./apps/notes.js", ["showStickyNote"]],
      ["./chapters/tutorial.js", ["connectHints", "connectRunner", "showTutorialProblem"]],
      ["./os/successTransition.js", ["runSuccessTransition"]],
      ["./os/desktop.js", ["mountDesktop as mountRealDesktop"]],
      ["./os/atmosphere.js", ["installAtmosphere"]],
      ["./os/questNotifier.js", ["installQuestNotifier"]],
      ["./os/thoughtBubble.js", ["installThoughtBubble"]],
      ["./game/devConsole.js", ["logConsoleMessage"]],
    ],
    exports: [],
    dynamic: 0,
  },
  "src/game/questEngine.js": {
    imports: [["./quests.js", ["QUEST_CATALOG", "RELEVANCE", "getQuest"]]],
    exports: [
      "IDLE_PERIOD_MS", "NEXT_TOAST_GAP_MS", "TOAST_VISIBLE_MS", "TYPING_RECHECK_MS",
      "WALLPAPER_GAP_MAX_MS", "WALLPAPER_GAP_MIN_MS", "WALLPAPER_GAP_MS",
      "activeQuestId", "createQuestState", "holdReason", "isRelevant", "nextWakeAt",
      "reduce", "step", "takeNext",
    ],
    dynamic: 0,
  },
  "src/os/questNotifier.js": {
    imports: [
      ["../game/questEngine.js", ["TOAST_VISIBLE_MS", "createQuestState", "nextWakeAt", "reduce", "step"]],
      ["../game/quests.js", ["getQuest"]],
      ["../game/progress.js", ["loadProgress as defaultLoad", "saveProgress as defaultSave", "updateProgress"]],
      ["../game/liveRegion.js", ["getSharedLiveRegion"]],
    ],
    exports: ["installQuestNotifier"],
    dynamic: 0,
  },
  "src/game/files.js": {
    imports: [],
    exports: [
      "FILES", "LATE_FILES", "THOUGHTS_FILE", "chapterLevel", "getFileStatus",
      "listExplorerFiles", "listFiles", "listStoryFiles", "prerequisiteLine", "routeOpen",
    ],
    dynamic: 0,
  },
};

for (const [file, expected] of Object.entries(EXPECTED_SHAPES)) {
  test(`${file} keeps its exported names and imports`, async () => {
    assert.deepEqual(moduleShape(file), expected);
    // Runtime export names agree for the modules that import without a browser.
    if (file !== "src/main.js") {
      const mod = await import(`../${file}`);
      assert.deepEqual(Object.keys(mod).sort(), expected.exports);
    }
  });
}

test("src/main.js names no Python Notes module and keeps its onAppOpened forwarding", () => {
  const src = read("src/main.js");
  assert.ok(!/python[-_ ]?notes|pythonEditor|scratchpad|pythonNotesCatalog/i.test(src));
  assert.match(src, /onAppOpened:\s*\(appId\)\s*=>\s*notify\(\{\s*type:\s*'appOpened',\s*appId\s*\}\)/);
});
