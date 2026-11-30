// Fresh tutorial finish: the required integration test (Requirement 12.2o) and the
// Tutorial_Session_Update method checks (Requirement 12.2p).
// Feature: hallowin-python-notes
//
// The integration part calls the real runSuccessTransition with a mountDesktop
// built like the src/main.js wrapper: the real mountDesktop with a fake
// Python_Runner, then the real installQuestNotifier with
// getProgress: () => desktop.getProgress(). One fake store backs every load and
// save. node:test mock timers give one fake clock and timer queue for the
// Desktop, the Quest_Notifier, and the fade timer. No browser, Pyodide, real
// storage, or real timers. The Atmosphere and the Thought_Bubble are left out:
// they do not take part in the quest flow under test.
// The Notes_Folder_Window checks (task 10.4, R3.12): after the transition the
// folder shows 01_print.txt as unlocked, and a folder that is already open when
// markTutorialComplete() runs updates the row in place without a focus move.

import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { makeDoc, keyEvent } from "./fakeDom.js";
import { runSuccessTransition, FADE_MS } from "../src/os/successTransition.js";
import { mountDesktop as mountRealDesktop } from "../src/os/desktop.js";
import { installQuestNotifier } from "../src/os/questNotifier.js";
import { createScareGate } from "../src/game/scares.js";
import { TOAST_VISIBLE_MS, NEXT_TOAST_GAP_MS } from "../src/game/questEngine.js";
import {
  defaultProgress,
  mergeProgress,
  serializeProgress,
  deserializeProgress,
} from "../src/game/progress.js";
import { CHAPTER1_PUZZLE } from "../src/chapters/chapter1.js";
import { applyCalmMode } from "../src/os/controls.js";
import { NOTE_FILE_NAMES } from "../src/game/pythonNotesCatalog.js";

const START_TIME = 1_000_000;

// The save a fresh player has while the tutorial is on screen.
const freshSave = () => ({ ...defaultProgress(), bootSeen: true, stickyDismissed: true });

// --- shared helpers ---

// One fake store: every load and save goes through the real serializer.
// `calls` (optional) is a shared call log.
function makeStore(initial, calls = null) {
  let raw = serializeProgress(initial);
  return {
    load() {
      if (calls) calls.push("load");
      return deserializeProgress(raw);
    },
    save(progress) {
      if (calls) calls.push("save");
      raw = serializeProgress(progress);
    },
    peek: () => deserializeProgress(raw), // read without logging
  };
}

// Fake Python_Runner; `next` is the outcome of the next run().
function makeRunner() {
  return {
    status: "ready",
    onStatusChange: null,
    calls: [],
    next: { stdout: "" },
    run(code) {
      this.calls.push(code);
      return Promise.resolve(this.next);
    },
    restart: () => Promise.resolve(),
  };
}

function makeFakeDoc() {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  return doc;
}

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

const cls = (name) => (e) => (e.className || "").split(/\s+/).includes(name);

// --- integration fixture (Requirement 12.2o) ---

// Builds the environment and a mountDesktop wrapper shaped like the one in
// src/main.js. The wrapper records what the test needs to observe.
// `openFolderOnMount`: the wrapper opens the Notes_Folder_Window right after
// mounting, focuses the 01_print.txt row, and records the row and the focus
// just before and after markTutorialComplete() runs (task 10.4).
function makeEnv({ openFolderOnMount = false } = {}) {
  const doc = makeFakeDoc();
  const store = makeStore(freshSave());
  const runner = makeRunner();
  const gate = createScareGate({ now: () => Date.now(), isCalmMode: () => false });
  const env = {
    doc,
    store,
    runner,
    gate,
    mounts: 0,
    atMount: [], // { stored, session } tutorialComplete when each Desktop mounted
    atShown: [], // session tutorialComplete at each Desktop_Shown_Event
    shows: [], // quest id of every Quest_Toast appended to the Toast_Host
    scares: [],
    desktop: null,
    quests: null,
    folderAtMount: null, // { row, label, focused } right after the folder opened
    aroundMark: [], // { before, after } of each markTutorialComplete() call
  };

  env.mountDesktop = (parent) => {
    env.mounts += 1;
    const storedBefore = store.peek().tutorialComplete;
    let quests = null;
    const notify = (event) => {
      if (quests) quests.notify(event);
    };
    const desktop = mountRealDesktop(parent, {
      doc,
      announce: () => {},
      onReset: () => {},
      noteKeystroke: () => gate.noteKeystroke(),
      runner,
      loadProgress: store.load,
      saveProgress: store.save,
      playSuccessChime: () => {},
      requestWallpaperScare: () => env.scares.push("wallpaper"),
      requestCorvinMessage: () => env.scares.push("corvin"),
      requestCorvinSecond: () => env.scares.push("corvinSecond"),
      onCountdownEnded: () => notify({ type: "countdownEnded" }),
      onEndingChosen: (choice) => notify({ type: "endingChosen", choice }),
      onDesktopShown: () => {
        env.atShown.push(desktop.getProgress().tutorialComplete);
        notify({ type: "desktopShown" });
      },
      onAppOpened: (appId) => notify({ type: "appOpened", appId }),
      onDiaryOpenedAfterSolve: () => notify({ type: "diaryOpenedAfterSolve" }),
      onFileOpenedAfterSolve: (fileId) => notify({ type: "fileOpenedAfterSolve", fileId }),
      onDialogOpen: () => notify({ type: "dialogOpened" }),
      onDialogClose: () => notify({ type: "dialogClosed" }),
    });
    env.atMount.push({ stored: storedBefore, session: desktop.getProgress().tutorialComplete });

    // Observe every Quest_Toast the notifier appends.
    const host = desktop.toastHost;
    const realAppend = host.append.bind(host);
    host.append = (...nodes) => {
      for (const n of nodes) if (n.classList.contains("quest-toast")) env.shows.push(n.dataset.questId);
      realAppend(...nodes);
    };

    quests = installQuestNotifier({
      toastHost: desktop.toastHost,
      announce: () => {},
      isTyping: () => gate.isTyping(),
      loadProgress: store.load,
      saveProgress: store.save,
      getProgress: () => desktop.getProgress(),
      openApp: desktop.openApp,
      openFile: desktop.openFile,
      focusFallback: desktop.focusIconGrid,
      isWallpaperToastVisible: () => false,
      doc,
    });
    const destroyDesktop = desktop.destroy;
    desktop.destroy = () => {
      quests.destroy();
      destroyDesktop();
    };
    env.desktop = desktop;
    env.quests = quests;
    if (openFolderOnMount) openFolderAndFocusRow(env, desktop);
    return desktop;
  };
  return env;
}

// The already-open case: open the folder while the session is not yet
// tutorialComplete, focus a row, and watch the markTutorialComplete() call.
function openFolderAndFocusRow(env, desktop) {
  desktop.openApp("pythonNotes");
  const row = folderRow(env, PRINT_NOTE);
  row.focus();
  env.folderAtMount = { row, label: row.getAttribute("aria-label"), focused: env.doc.activeElement };
  const realMark = desktop.markTutorialComplete;
  desktop.markTutorialComplete = () => {
    const snap = () => ({
      label: row.getAttribute("aria-label"),
      focused: env.doc.activeElement,
      session: desktop.getProgress().tutorialComplete,
      stored: env.store.peek().tutorialComplete,
    });
    const before = snap();
    realMark();
    env.aroundMark.push({ before, after: snap() });
  };
}

// --- Notes_Folder_Window helpers (task 10.4) ---

const FOLDER_ID = "app:pythonNotes";
const PRINT_NOTE = "01_print.txt";
const UNLOCKED_PRINT_LABEL = "01_print.txt, print() shows text, unlocked";
const lockedLabel = (fileName) => `${fileName}, locked. Solve a puzzle to unlock.`;

const folderWindow = (env) =>
  env.desktop.element.querySelector(`div.window[data-window-id="${FOLDER_ID}"]`);
const folderRows = (env) => {
  const win = folderWindow(env);
  return win ? win.querySelectorAll('div[role="option"]') : [];
};
const folderRow = (env, fileName) => folderRows(env).find((r) => r.dataset.fileName === fileName) || null;

// 01_print.txt is unlocked; the six chapter Notes stay locked (Chapter 1 not solved).
function assertOnlyPrintUnlocked(env) {
  const rows = folderRows(env);
  assert.deepEqual(rows.map((r) => r.dataset.fileName), [...NOTE_FILE_NAMES]);
  assert.equal(folderRow(env, PRINT_NOTE).getAttribute("aria-label"), UNLOCKED_PRINT_LABEL);
  for (const row of rows.slice(1)) {
    assert.equal(row.getAttribute("aria-label"), lockedLabel(row.dataset.fileName));
  }
}

// Runs `fn` with mocked timers and Date, and always tears everything down.
const withEnv = (fn, options) => async () => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: START_TIME });
  const env = makeEnv(options);
  try {
    await fn(env);
  } finally {
    if (env.desktop) env.desktop.destroy();
    applyCalmMode(false);
    mock.timers.reset();
  }
};

// The visible Quest_Toast element, or null.
const visibleToast = (env) => env.desktop.toastHost.children.find(cls("quest-toast")) || null;
const toastTitle = (env) => {
  const el = visibleToast(env);
  return el ? el.querySelector("span.quest-toast__title").textContent : null;
};
const countOf = (list, id) => list.filter((x) => x === id).length;

// The tutorial's onSuccess as in src/main.js: run the transition, then markShown after the fade.
function finishTutorial(env) {
  const root = env.doc.createElement("div");
  const lock = env.doc.createElement("div");
  root.append(lock);
  const result = runSuccessTransition({
    root,
    lockScreenEl: lock,
    mountDesktop: env.mountDesktop,
    feedbackEl: env.doc.createElement("p"),
    announce: () => {},
    playChime: () => false,
    load: env.store.load,
    save: env.store.save,
  });
  result.done.then(() => result.desktop.markShown());
  return { root, lock, result };
}

// Tutorial finish up to the visible find-diary toast, with the checks of R12.2o.
async function finishAndShowFindDiary(env) {
  const { root, lock, result } = finishTutorial(env);

  // Mounted while the stored flag was still false.
  assert.equal(env.mounts, 1);
  assert.deepEqual(env.atMount, [{ stored: false, session: false }]);

  // After the synchronous run, the store and the session copy both have it.
  assert.equal(env.store.peek().tutorialComplete, true, "stored tutorialComplete");
  assert.equal(result.desktop, env.desktop);
  assert.equal(env.desktop.getProgress().tutorialComplete, true, "session tutorialComplete");

  // Nothing shows during the fade.
  mock.timers.tick(FADE_MS - 1);
  await flush();
  assert.deepEqual(env.atShown, []);
  assert.deepEqual(env.shows, []);

  mock.timers.tick(1);
  await flush();
  assert.equal(lock.parentNode, null, "lock screen removed after the fade");
  assert.deepEqual(env.atShown, [true], "session had tutorialComplete at markShown");
  assert.deepEqual(env.shows, ["find-diary"]);
  assert.equal(toastTitle(env), "New Quest: Find Mira's diary");
  return root;
}

// After "New note: print()" showed: close it, then send tick, activity, and dialog events.
async function laterEvents(env) {
  visibleToast(env).querySelector(".toast__close").dispatch("click");
  for (let i = 0; i < 3; i++) env.quests.notify({ type: "tick" });
  mock.timers.tick(1_000);
  env.doc.dispatch("keydown", keyEvent("a"));
  env.gate.noteKeystroke();
  mock.timers.tick(500);
  env.doc.dispatch("pointerdown", {});
  env.doc.dispatch("wheel", {});
  mock.timers.tick(3_000);
  // A Not_Available_Dialog: dialogOpened, then dialogClosed.
  env.desktop.openFile("messages.db");
  const close = env.desktop.dialogLayer.find(cls("unlock-dialog__close"));
  assert.ok(close, "Not_Available_Dialog opened");
  close.dispatch("click");
  for (let i = 0; i < 3; i++) env.quests.notify({ type: "tick" });
  env.quests.notify({ type: "activity" });
  mock.timers.tick(20_000);
  await flush();
}

// Solves the Chapter 1 puzzle with the fake runner and lets every toast run.
async function solveChapter1(env) {
  const route = env.desktop.openFile("mira_diary.txt");
  assert.equal(route.kind, "puzzle");
  env.runner.next = { stdout: CHAPTER1_PUZZLE.expectedOutput };
  env.desktop.dialogLayer.find(cls("puzzle__run")).dispatch("click");
  await flush();
  assert.equal(env.store.peek().chapter1Complete, true);
  mock.timers.tick(1_200); // success close and reward window
  await flush();
  for (let i = 0; i < 4; i++) {
    mock.timers.tick(TOAST_VISIBLE_MS + NEXT_TOAST_GAP_MS);
    await flush();
  }
}

// Shared tail of both cases, starting with "New note: print()" visible.
async function checkRestOfSession(env, root) {
  assert.equal(toastTitle(env), "New note: print()");
  assert.equal(visibleToast(env).dataset.questId, "note-print");
  // Same session: no reload and no second Desktop.
  assert.equal(env.mounts, 1);
  assert.equal(root.querySelectorAll("section.desktop-root").length, 1);

  await laterEvents(env);
  assert.equal(countOf(env.shows, "note-print"), 1, "note-print shows exactly once");
  assert.deepEqual(env.shows, ["find-diary", "note-print"]);
  assert.deepEqual(env.store.peek().shownQuestIds, ["find-diary", "note-print"]);

  // The Notes_Folder_Window in the same session shows 01_print.txt as unlocked (R12.2o).
  env.desktop.openApp("pythonNotes");
  assert.ok(folderWindow(env), "Notes_Folder_Window opened");
  assertOnlyPrintUnlocked(env);
  env.desktop.wm.close(FOLDER_ID);
  assert.equal(folderWindow(env), null);
  assert.equal(env.mounts, 1);

  // Chapter 1 in the same session (R9.17).
  await solveChapter1(env);
  assert.deepEqual(env.shows, ["find-diary", "note-print", "diary-unlocked", "messages-db", "note-variables"]);
  assert.equal(countOf(env.shows, "note-print"), 1);
  assert.deepEqual(env.store.peek().shownQuestIds, [
    "find-diary", "note-print", "diary-unlocked", "messages-db", "note-variables",
  ]);
  assert.deepEqual(env.scares, ["wallpaper"], "the Chapter 1 Success_Flow is unchanged");
  assert.equal(env.mounts, 1);
}

// --- integration (Requirement 12.2o) ---

test(
  "fresh tutorial finish, case A: find-diary closed by its close button, then New note: print() shows",
  withEnv(async (env) => {
    const root = await finishAndShowFindDiary(env);
    visibleToast(env).querySelector(".toast__close").dispatch("click");
    assert.equal(visibleToast(env), null);
    mock.timers.tick(NEXT_TOAST_GAP_MS);
    await flush();
    assert.deepEqual(env.shows, ["find-diary", "note-print"]);
    await checkRestOfSession(env, root);
  })
);

test(
  "fresh tutorial finish, case B: find-diary auto-dismissed, then New note: print() shows",
  withEnv(async (env) => {
    const root = await finishAndShowFindDiary(env);
    mock.timers.tick(TOAST_VISIBLE_MS);
    await flush();
    assert.equal(visibleToast(env), null, "find-diary auto-dismissed");
    mock.timers.tick(NEXT_TOAST_GAP_MS);
    await flush();
    assert.deepEqual(env.shows, ["find-diary", "note-print"]);
    await checkRestOfSession(env, root);
  })
);

test(
  "fresh tutorial finish with the Notes_Folder_Window already open: 01_print.txt turns unlocked in place, focus stays",
  withEnv(
    async (env) => {
      const { result } = finishTutorial(env);

      // The folder opened on the new Desktop while the session was not tutorialComplete.
      const { row, label, focused } = env.folderAtMount;
      assert.equal(label, lockedLabel(PRINT_NOTE), "locked when the folder opened");
      assert.equal(focused, row, "the 01_print.txt row had focus");
      const win = folderWindow(env);
      const rowsBefore = folderRows(env);

      // markTutorialComplete ran once, after the save; the row was still locked
      // right before it, unlocked right after it, and focus never moved.
      assert.equal(env.aroundMark.length, 1);
      const [{ before, after }] = env.aroundMark;
      assert.deepEqual(
        { ...before, focused: before.focused === row },
        { label: lockedLabel(PRINT_NOTE), focused: true, session: false, stored: true }
      );
      assert.deepEqual(
        { ...after, focused: after.focused === row },
        { label: UNLOCKED_PRINT_LABEL, focused: true, session: true, stored: true }
      );

      // Same window, same row elements, updated in place; focus still on the row.
      assert.equal(result.desktop, env.desktop);
      assert.equal(folderWindow(env), win, "the window was not closed or rebuilt");
      assert.equal(folderRow(env, PRINT_NOTE), row, "the same row element");
      assert.deepEqual(folderRows(env), rowsBefore);
      assert.ok(row.classList.contains("python-notes__item--unlocked"));
      assertOnlyPrintUnlocked(env);
      assert.equal(env.doc.activeElement, row, "no focus move");

      // The rest of the fresh finish is unchanged: find-diary shows first after the fade.
      mock.timers.tick(FADE_MS);
      await flush();
      assert.deepEqual(env.atShown, [true]);
      assert.deepEqual(env.shows, ["find-diary"]);
      assert.equal(folderRow(env, PRINT_NOTE), row);
      assert.equal(row.getAttribute("aria-label"), UNLOCKED_PRINT_LABEL);
      assert.equal(env.mounts, 1);
    },
    { openFolderOnMount: true }
  )
);

// --- the method (Requirement 12.2p) ---

const HOOK_NAMES = [
  "announce", "onReset", "noteKeystroke", "onDesktopShown", "onAppOpened",
  "onDiaryOpenedAfterSolve", "onFileOpenedAfterSolve", "onDialogOpen", "onDialogClose",
  "onCountdownEnded", "onEndingChosen", "requestWallpaperScare", "requestCorvinMessage",
  "requestCorvinSecond", "showSignInToast",
];

// A real Desktop with every callback logged and a logged store.
function methodFixture(progress) {
  const doc = makeFakeDoc();
  const root = doc.createElement("div");
  const log = [];
  const hooks = {};
  for (const name of HOOK_NAMES) hooks[name] = () => log.push(name);
  const desktop = mountRealDesktop(root, {
    doc,
    progress,
    runner: makeRunner(),
    loadProgress: () => {
      log.push("load");
      return defaultProgress();
    },
    saveProgress: () => log.push("save"),
    playSuccessChime: () => {},
    ...hooks,
  });
  return { doc, desktop, log };
}

const withMethodFixture = (progress, fn) => () => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const f = methodFixture(progress);
  try {
    fn(f);
  } finally {
    f.desktop.destroy();
    applyCalmMode(false);
    mock.timers.reset();
  }
};

const SESSION = Object.freeze({
  ...defaultProgress(),
  bootSeen: true,
  stickyDismissed: true,
  chapter1HintLevel: 2,
  shownQuestIds: ["find-diary"],
  shownThoughtIds: ["t-desktop"],
});

test(
  "markTutorialComplete sets only tutorialComplete, saves nothing, fires no hook, moves no focus",
  withMethodFixture(structuredClone(SESSION), (f) => {
    const before = structuredClone(f.desktop.getProgress());
    const focused = f.doc.activeElement;
    f.log.length = 0;
    f.desktop.markTutorialComplete();
    const after = f.desktop.getProgress();
    assert.deepEqual(after, { ...before, tutorialComplete: true });
    assert.deepEqual(after, mergeProgress(before, { tutorialComplete: true }));
    assert.deepEqual(f.log, [], "no save, load, or hook");
    assert.equal(f.doc.activeElement, focused);
    mock.timers.tick(10_000);
    assert.deepEqual(f.log, []);
  })
);

test("markTutorialComplete keeps an unusual session object's other fields", () => {
  const unusual = { custom: "keep me", chapter1Complete: "yes", version: 99, shownThoughtIds: "none" };
  const original = structuredClone(unusual);
  withMethodFixture(unusual, (f) => {
    f.log.length = 0;
    f.desktop.markTutorialComplete();
    assert.deepEqual(f.desktop.getProgress(), { ...original, tutorialComplete: true });
    assert.deepEqual(unusual, original, "the old session object is not changed");
    assert.deepEqual(f.log, []);
  })();
});

test("markTutorialComplete does nothing after destroy()", () => {
  const f = methodFixture(structuredClone(SESSION));
  const before = f.desktop.getProgress();
  f.desktop.destroy();
  f.log.length = 0;
  assert.doesNotThrow(() => f.desktop.markTutorialComplete());
  assert.equal(f.desktop.getProgress(), before);
  assert.equal(f.desktop.getProgress().tutorialComplete, false);
  assert.deepEqual(f.log, []);
});

// --- the call in runSuccessTransition (Requirement 12.2p) ---

// Fixture like tests/screens.test.js, with one shared call log.
// `method`: "log" (records), "throw" (records, then throws), or "none".
function transitionFixture({ method = "log", saveThrows = false } = {}) {
  const doc = makeFakeDoc();
  const root = doc.createElement("div");
  const lock = doc.createElement("div");
  root.append(lock);
  const log = [];
  const timers = [];
  const saved = [];
  const stored = { ...freshSave(), extra: "kept" };
  let desktop = null;
  const mountDesktop = (parent) => {
    log.push("mountDesktop");
    const el = doc.createElement("div");
    parent.append(el);
    desktop = { element: el, destroy() {} };
    if (method !== "none") {
      desktop.markTutorialComplete = () => {
        log.push("markTutorialComplete");
        if (method === "throw") throw new Error("session update failed");
      };
    }
    return desktop;
  };
  const run = () => {
    const result = runSuccessTransition({
      root,
      lockScreenEl: lock,
      mountDesktop,
      playChime: () => false,
      load: () => {
        log.push("load");
        return { ...stored };
      },
      save: (p) => {
        log.push("save");
        if (saveThrows) throw new Error("storage blocked");
        saved.push(p);
      },
      setTimer: (fn, ms) => timers.push({ fn, ms }),
    });
    log.push("returned");
    return result;
  };
  return { root, lock, log, timers, saved, stored, run, getDesktop: () => desktop };
}

test("runSuccessTransition calls markTutorialComplete once, after the save, before it returns", () => {
  const f = transitionFixture();
  f.run();
  assert.deepEqual(f.log, ["mountDesktop", "load", "save", "markTutorialComplete", "returned"]);
});

test("runSuccessTransition still calls markTutorialComplete when the save throws", () => {
  const f = transitionFixture({ saveThrows: true });
  const result = f.run();
  assert.deepEqual(f.log, ["mountDesktop", "load", "save", "markTutorialComplete", "returned"]);
  assert.equal(result.desktop, f.getDesktop());
  assert.equal(f.timers.length, 1);
  assert.equal(f.timers[0].ms, 2000);
});

for (const method of ["none", "throw"]) {
  const label = method === "none" ? "a Desktop without the method" : "a throwing method";
  test(`with ${label}, the fade, timer, saved object, and result stay as before`, async () => {
    const f = transitionFixture({ method });
    const result = f.run();
    assert.equal(countOf(f.log, "markTutorialComplete"), method === "throw" ? 1 : 0);
    assert.equal(f.lock.style.opacity, "0");
    assert.equal(f.lock.style.pointerEvents, "none");
    assert.equal(f.lock.getAttribute("aria-hidden"), "true");
    assert.deepEqual(f.saved, [{ ...f.stored, tutorialComplete: true }]);
    assert.equal(f.timers.length, 1);
    assert.equal(f.timers[0].ms, 2000);
    assert.deepEqual(Object.keys(result).sort(), ["desktop", "done"]);
    assert.equal(result.desktop, f.getDesktop());
    assert.ok(result.done instanceof Promise);
    assert.equal(f.lock.parentNode, f.root, "lock screen stays until the timer fires");
    f.timers[0].fn();
    await result.done;
    assert.equal(f.lock.parentNode, null);
  });
}
