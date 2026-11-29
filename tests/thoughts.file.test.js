// thoughts.txt: the Explorer_Files list, the Thoughts_File entry, and the
// Thoughts_Window on the fake DOM Desktop (task 8.2).
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import {
  FILES, LATE_FILES, THOUGHTS_FILE, listExplorerFiles, listStoryFiles, listFiles,
  getFileStatus, routeOpen,
} from "../src/game/files.js";
import { THOUGHT_CATALOG, THOUGHTS_EMPTY_TEXT, getThought } from "../src/game/thoughts.js";
import { createThoughtState, reduceThought } from "../src/game/thoughtEngine.js";
import { mountDesktop, TASKBAR_PX } from "../src/os/desktop.js";
import { defaultProgress } from "../src/game/progress.js";
import { renderNotes } from "../src/apps/notes.js";
import { applyCalmMode } from "../src/os/controls.js";
import { makeDoc } from "./fakeDom.js";

const FLAGS = [
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
];

// Progress at Chapter_Level 0 to 6.
function progressAt(level, extra = {}) {
  const p = { ...defaultProgress() };
  FLAGS.forEach((key, i) => (p[key] = level >= i + 1));
  return { ...p, ...extra };
}

// [id, chapter, hasPuzzle] of the Explorer_Files in order (design.md "Explorer_Files").
const EXPLORER = [
  ["mira_diary.txt", 1, true], ["messages.db", 2, true], ["contacts.zip", 3, true],
  ["note.txt", null, false], ["thoughts.txt", null, false], ["Private/", 4, true],
  ["door_log.csv", 5, true], ["trace.exe", 6, true], ["send_evidence.exe", 6, false],
];
const EXPLORER_IDS = EXPLORER.map(([id]) => id);
const START_FILES = ["contacts.zip", "messages.db", "mira_diary.txt", "note.txt"];

// Expected status of every Explorer_File at a Chapter_Level.
function statusesAt(level) {
  const out = {};
  for (const [id, chapter, hasPuzzle] of EXPLORER) {
    if (chapter === null || level >= chapter) out[id] = "unlocked";
    else if (hasPuzzle && level === chapter - 1) out[id] = "locked";
    else out[id] = "unavailable";
  }
  return out;
}

const text = (id) => getThought(id).text;

// ---- Pure: Explorer_Files and the Thoughts_File --------------------------------

for (let level = 0; level <= 6; level++) {
  test(`listExplorerFiles at Chapter_Level ${level}: nine files in order with their statuses`, () => {
    const files = listExplorerFiles(progressAt(level));
    assert.deepEqual(files.map((f) => f.id), EXPLORER_IDS);
    const expected = statusesAt(level);
    for (const f of files) assert.equal(f.status, expected[f.id], f.id);
    assert.equal(files[4].status, "unlocked", "thoughts.txt is always unlocked");
    // The other eight equal listStoryFiles exactly.
    assert.deepEqual(files.filter((f) => f.id !== "thoughts.txt"), listStoryFiles(progressAt(level)));
  });

  test(`routeOpen("thoughts.txt") at Chapter_Level ${level} stays unavailable`, () => {
    const p = progressAt(level);
    assert.deepEqual(routeOpen("thoughts.txt", p), { kind: "unavailable", fileId: "thoughts.txt" });
    assert.equal(getFileStatus("thoughts.txt", p), "unavailable");
    assert.deepEqual(listFiles(p).map((f) => f.id), ["mira_diary.txt", "messages.db", "contacts.zip", "note.txt"]);
  });
}

test("thoughts.txt is unlocked for odd Progress values", () => {
  for (const p of [null, undefined, 0, "x", [], { chapter1Complete: "yes" }, { chapter2Complete: true }]) {
    const files = listExplorerFiles(p);
    assert.deepEqual(files.map((f) => f.id), EXPLORER_IDS);
    assert.equal(files[4].status, "unlocked");
  }
});

test("THOUGHTS_FILE has the Thoughts_File fields and is frozen and kept out of FILES and LATE_FILES", () => {
  assert.equal(THOUGHTS_FILE.id, "thoughts.txt");
  assert.equal(THOUGHTS_FILE.name, "thoughts.txt");
  assert.equal(THOUGHTS_FILE.kind, "text");
  assert.equal(THOUGHTS_FILE.puzzleId, null);
  assert.equal(THOUGHTS_FILE.chapter, null);
  assert.equal(THOUGHTS_FILE.opens, "thoughts");
  assert.ok(Object.isFrozen(THOUGHTS_FILE));
  // ES modules are strict, so writing a frozen field throws.
  assert.throws(() => {
    THOUGHTS_FILE.id = "other";
  }, TypeError);
  assert.ok(![...FILES, ...LATE_FILES].some((f) => f.id === "thoughts.txt"));
  // The listed entry is a copy, so the frozen entry never gains a status.
  const listed = listExplorerFiles(progressAt(0))[4];
  assert.notEqual(listed, THOUGHTS_FILE);
  assert.equal("status" in THOUGHTS_FILE, false);
});

// ---- Fake DOM Desktop ----------------------------------------------------------

const HOOKS = [
  "onDesktopShown", "onAppOpened", "onDiaryOpenedAfterSolve", "onFileOpenedAfterSolve",
  "onDialogOpen", "onDialogClose", "onEndingChosen", "onCountdownEnded",
  "requestWallpaperScare", "requestCorvinMessage", "requestCorvinSecond",
];

// Desktop hook -> Thought_Engine event, as main.js forwards them.
const ENGINE_EVENTS = {
  onDesktopShown: () => ({ type: "desktopShown" }),
  onDiaryOpenedAfterSolve: () => ({ type: "diaryOpenedAfterSolve" }),
  onFileOpenedAfterSolve: (fileId) => ({ type: "fileOpenedAfterSolve", fileId }),
  onDialogOpen: () => ({ type: "dialogOpened" }),
  onDialogClose: () => ({ type: "dialogClosed" }),
  onEndingChosen: (choice) => ({ type: "endingChosen", choice }),
};

// Runner that records any property access, for "never touched" checks.
function makeSpyRunner(calls) {
  return new Proxy({}, { get: (_, name) => { calls.push(String(name)); return () => {}; } });
}

// Mounts a Desktop with a spy Notes renderer, logged hooks, and a real
// Thought_Engine fed by the hooks (no Thought_Bubble installed).
function fixture({ progress = progressAt(0), screen = { width: 1280, height: 720 } } = {}) {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  const root = doc.createElement("div");
  const log = [];
  const engine = { state: createThoughtState({ shownIds: [] }) };
  const hooks = {};
  for (const name of HOOKS) {
    hooks[name] = (...args) => {
      log.push({ name, args });
      const make = ENGINE_EVENTS[name];
      if (make) engine.state = reduceThought(engine.state, make(...args), { now: 0, typing: false, progress });
    };
  }
  let stored = structuredClone(progress);
  const saves = [];
  const notesCalls = [];
  const runnerCalls = [];
  const desktop = mountDesktop(root, {
    doc,
    progress: structuredClone(progress),
    runner: makeSpyRunner(runnerCalls),
    loadProgress: () => structuredClone(stored),
    saveProgress: (p) => {
      saves.push(p);
      stored = structuredClone(p);
    },
    screen: () => screen,
    now: () => new Date(2026, 0, 15, 0, 7),
    renderers: {
      notes: (el, ctx) => {
        notesCalls.push(ctx);
        return renderNotes(el, ctx);
      },
    },
    ...hooks,
  });
  return { doc, desktop, log, engine, saves, notesCalls, runnerCalls };
}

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

const THOUGHTS_ID = "file:thoughts.txt";
const windowIds = (f) => Object.keys(f.desktop.wm.getState().windows);
const windowEl = (f, id) => f.desktop.element.querySelector(`div.window[data-window-id="${id}"]`);
const thoughtsArticle = (f) => windowEl(f, THOUGHTS_ID).find((e) => e.tagName === "ARTICLE");
const lines = (f) => thoughtsArticle(f).children.map((p) => p.textContent);
const explorerRows = (f) => f.desktop.element.querySelectorAll("div.explorer__item");
const dialogCount = (f) => f.desktop.dialogLayer.querySelectorAll(".unlock-dialog").length;

function explorerStatus(f, fileId) {
  const row = f.desktop.element.querySelector(`div.explorer__item[data-file-id="${fileId}"]`);
  const m = /explorer__item--(\w+)/.exec(row.className);
  return m ? m[1] : null;
}

function startMenuFiles(f) {
  return f.desktop.element.querySelectorAll("button.start-menu__file").map((b) => b.dataset.fileId).sort();
}

test(
  "the File_Explorer shows nine rows with thoughts.txt after note.txt, also after refreshFileStates",
  withDesktop({ progress: progressAt(1) }, (f) => {
    f.desktop.openApp("explorer");
    assert.deepEqual(explorerRows(f).map((r) => r.dataset.fileId), EXPLORER_IDS);
    for (const [id, status] of Object.entries(statusesAt(1))) assert.equal(explorerStatus(f, id), status, id);

    f.desktop.refreshFileStates(progressAt(5));
    assert.deepEqual(explorerRows(f).map((r) => r.dataset.fileId), EXPLORER_IDS);
    for (const [id, status] of Object.entries(statusesAt(5))) assert.equal(explorerStatus(f, id), status, id);
    assert.equal(explorerStatus(f, "thoughts.txt"), "unlocked");
  })
);

test(
  "the Start_Menu keeps the four Recommended files, also after refreshFileStates",
  withDesktop({ progress: progressAt(3) }, (f) => {
    assert.deepEqual(startMenuFiles(f), START_FILES);
    f.desktop.refreshFileStates(progressAt(6));
    assert.deepEqual(startMenuFiles(f), START_FILES);
  })
);

test(
  'openFile("thoughts.txt") opens file:thoughts.txt titled "thoughts.txt", and a second open focuses it',
  withDesktop({}, (f) => {
    const route = f.desktop.openFile("thoughts.txt");
    assert.deepEqual(route, { kind: "thoughts", fileId: "thoughts.txt" });
    assert.deepEqual(windowIds(f), [THOUGHTS_ID]);
    assert.equal(f.desktop.wm.getState().windows[THOUGHTS_ID].title, "thoughts.txt");
    assert.equal(f.notesCalls.length, 1);
    const first = thoughtsArticle(f);

    f.desktop.openApp("explorer");
    assert.equal(f.desktop.wm.getState().focusedId, "app:explorer");
    assert.deepEqual(f.desktop.openFile("thoughts.txt"), { kind: "thoughts", fileId: "thoughts.txt" });
    assert.equal(f.desktop.wm.getState().focusedId, THOUGHTS_ID);
    assert.deepEqual(windowIds(f).sort(), ["app:explorer", THOUGHTS_ID].sort());
    assert.equal(f.notesCalls.length, 1, "focused, not rendered again");
    assert.equal(thoughtsArticle(f), first);
  })
);

test(
  "a File_Explorer double-click on thoughts.txt opens the Thoughts_Window, and a second one focuses it",
  withDesktop({ progress: progressAt(2) }, (f) => {
    f.desktop.openApp("explorer");
    const row = () => f.desktop.element.querySelector('div.explorer__item[data-file-id="thoughts.txt"]');
    row().dispatch("dblclick");
    assert.ok(windowIds(f).includes(THOUGHTS_ID));
    assert.equal(f.desktop.wm.getState().windows[THOUGHTS_ID].title, "thoughts.txt");
    assert.equal(f.desktop.wm.getState().focusedId, THOUGHTS_ID);
    assert.equal(dialogCount(f), 0);

    f.desktop.wm.focus("app:explorer");
    assert.equal(f.desktop.wm.getState().focusedId, "app:explorer");
    row().dispatch("dblclick");
    assert.equal(f.desktop.wm.getState().focusedId, THOUGHTS_ID);
    assert.equal(windowIds(f).filter((id) => id === THOUGHTS_ID).length, 1);
    assert.equal(f.notesCalls.length, 1);
  })
);

// ---- Content ---------------------------------------------------------------------

test(
  'the empty Thoughts_Window shows the single line "Nothing yet." in the Thought_Voice',
  withDesktop({}, (f) => {
    assert.equal(THOUGHTS_EMPTY_TEXT, "Nothing yet.");
    f.desktop.openFile("thoughts.txt");
    assert.deepEqual(lines(f), ["Nothing yet."]);
    const article = thoughtsArticle(f);
    assert.equal(article.className, "notes-article notes-article--thought");
    assert.equal(article.getAttribute("tabindex"), "0");
    assert.equal(article.getAttribute("aria-label"), "thoughts.txt");
    const ctx = f.notesCalls.at(-1);
    assert.equal(ctx.thought, true);
    assert.equal(ctx.handwriting, false);
    assert.equal(ctx.focusable, true);
    assert.equal(ctx.label, "thoughts.txt");
  })
);

test(
  "the Thoughts_Window lists the lines in Shown_Thought_Ids order, not catalog order",
  withDesktop({}, (f) => {
    f.desktop.setShownThoughtIds(["t-messages", "t-desktop", "t-diary"]);
    f.desktop.openFile("thoughts.txt");
    assert.deepEqual(lines(f), [text("t-messages"), text("t-desktop"), text("t-diary")]);
    assert.deepEqual(f.desktop.getProgress().shownThoughtIds, ["t-messages", "t-desktop", "t-diary"]);
  })
);

test(
  'setShownThoughtIds appends lines while open, replaces "Nothing yet.", and never moves focus',
  withDesktop({}, (f) => {
    f.desktop.openFile("thoughts.txt");
    const article = thoughtsArticle(f);
    assert.deepEqual(lines(f), ["Nothing yet."]);

    // Focus inside the Thoughts_Window stays on the same article.
    article.focus();
    f.desktop.setShownThoughtIds(["t-desktop"]);
    assert.equal(thoughtsArticle(f), article, "same article, not re-rendered");
    assert.deepEqual(lines(f), [text("t-desktop")]);
    assert.equal(f.doc.activeElement, article);
    const firstLine = article.children[0];

    // Focus in another window stays there.
    f.desktop.openApp("explorer");
    const focused = f.doc.activeElement;
    const focusedId = f.desktop.wm.getState().focusedId;
    assert.equal(focusedId, "app:explorer");
    f.desktop.setShownThoughtIds(["t-desktop", "t-diary", "t-teamlink"]);
    assert.deepEqual(lines(f), [text("t-desktop"), text("t-diary"), text("t-teamlink")]);
    assert.equal(article.children[0], firstLine, "earlier lines are kept, new ones appended");
    assert.equal(f.doc.activeElement, focused);
    assert.equal(f.desktop.wm.getState().focusedId, focusedId);
    for (const p of article.children) assert.equal(p.className, "notes-article__line");
    assert.equal(f.notesCalls.length, 1);
    assert.equal(f.saves.length, 0, "the Desktop saves no thought ids");
  })
);

test(
  "a Desktop without the Thought_Bubble lists the saved shownThoughtIds",
  withDesktop({ progress: progressAt(2, { shownThoughtIds: ["t-desktop", "t-diary", "t-teamlink"] }) }, (f) => {
    f.desktop.openFile("thoughts.txt");
    assert.deepEqual(lines(f), [text("t-desktop"), text("t-diary"), text("t-teamlink")]);
  })
);

test(
  "a Desktop without the Thought_Bubble cleans unknown and repeated saved ids",
  withDesktop({ progress: progressAt(0, { shownThoughtIds: ["t-diary", "bogus", "t-desktop", "t-diary"] }) }, (f) => {
    f.desktop.openFile("thoughts.txt");
    assert.deepEqual(lines(f), [text("t-diary"), text("t-desktop")]);
  })
);

test(
  "the Thoughts_Window can list all twelve Thoughts",
  withDesktop({ progress: progressAt(6) }, (f) => {
    const ids = THOUGHT_CATALOG.map((t) => t.id);
    f.desktop.setShownThoughtIds(ids);
    f.desktop.openFile("thoughts.txt");
    assert.deepEqual(lines(f), THOUGHT_CATALOG.map((t) => t.text));
  })
);

// ---- No side effects -----------------------------------------------------------

test(
  "opening thoughts.txt calls no hook, opens no dialog, touches no runner, and queues no Thought",
  withDesktop({ progress: progressAt(6) }, (f) => {
    const before = f.engine.state;
    const route = f.desktop.openFile("thoughts.txt");
    // routeOpen would answer "unavailable" and open the Not_Available_Dialog.
    assert.deepEqual(route, { kind: "thoughts", fileId: "thoughts.txt" });
    assert.equal(dialogCount(f), 0);
    assert.equal(f.notesCalls.at(-1).thought, true, "rendered by the Thoughts_Window path");
    assert.deepEqual(f.log, []);
    assert.deepEqual(f.runnerCalls, []);
    assert.equal(f.engine.state, before);
    assert.deepEqual(f.engine.state.queue, []);
    assert.deepEqual(f.engine.state.shownIds, []);
    mock.timers.tick(10000);
    assert.deepEqual(f.log, []);
    assert.equal(f.saves.length, 0);
  })
);

test(
  "a File_Explorer double-click on thoughts.txt calls no hook and queues no Thought",
  withDesktop({ progress: progressAt(6) }, (f) => {
    f.desktop.openApp("explorer");
    assert.deepEqual(f.log.map((e) => e.name), ["onAppOpened"]);
    const before = f.engine.state;
    f.desktop.element.querySelector('div.explorer__item[data-file-id="thoughts.txt"]').dispatch("dblclick");
    assert.ok(windowIds(f).includes(THOUGHTS_ID));
    assert.deepEqual(f.log.map((e) => e.name), ["onAppOpened"]);
    assert.equal(f.engine.state, before);
    assert.deepEqual(f.engine.state.queue, []);
    assert.equal(dialogCount(f), 0);
    assert.deepEqual(f.runnerCalls, []);
  })
);

test(
  "openFile(\"thoughts.txt\") while a dialog is open opens no window and still skips routeOpen",
  withDesktop({ progress: progressAt(0) }, (f) => {
    f.desktop.openFile("door_log.csv"); // Not_Available_Dialog
    assert.equal(dialogCount(f), 1);
    const logged = f.log.length;
    assert.deepEqual(f.desktop.openFile("thoughts.txt"), { kind: "thoughts", fileId: "thoughts.txt" });
    assert.ok(!windowIds(f).includes(THOUGHTS_ID));
    assert.equal(dialogCount(f), 1);
    assert.equal(f.log.length, logged);
  })
);

// ---- Window bounds ---------------------------------------------------------------

for (const screen of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
  test(
    `the Thoughts_Window fits above the Taskbar at ${screen.width}x${screen.height}`,
    withDesktop({ progress: progressAt(6), screen }, (f) => {
      f.desktop.setShownThoughtIds(THOUGHT_CATALOG.map((t) => t.id));
      f.desktop.openFile("thoughts.txt");
      const w = f.desktop.wm.getState().windows[THOUGHTS_ID];
      assert.ok(w, "open");
      assert.ok(w.x >= 0 && w.y >= 0, "starts inside the screen");
      assert.ok(w.x + w.w <= screen.width, "fits the width");
      assert.ok(w.y + w.h <= screen.height - TASKBAR_PX, "stays above the Taskbar");
    })
  );
}
