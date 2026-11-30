// Dialog guard tests for Python Notes on the real Desktop (R7.1, R7.2, R12.2j).
// With each kind of Desktop_Dialog open (Puzzle_Dialog, Not_Available_Dialog,
// Ending_Choice_Dialog, Ending_B_Screen): openApp("pythonNotes"), openFile for
// a Note_File_Name, and a "Try it" request open no window, a "Try it" request
// changes no Code_Box, and the Scratchpad makes no Live_Region announcement.
// The Desktop subtree is inert while a dialog is open; the fake DOM ignores
// inert, so a click dispatched on the Try_It_Button reaches its handler.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { mountDesktop } from "../src/os/desktop.js";
import { defaultProgress } from "../src/game/progress.js";
import { PYTHON_NOTES } from "../src/game/pythonNotesCatalog.js";
import { CHOICE_CLOSE, SIGN_IN_HOLD_MS } from "../src/game/ending.js";
import { STATUS_TEXT } from "../src/chapters/tutorial.js";
import { applyCalmMode } from "../src/os/controls.js";
import { makeDoc } from "./fakeDom.js";

const CHAPTER_KEYS = [
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
];

// Progress with Tutorial_Done at a Chapter_Level.
function progressAt(level) {
  const p = { ...defaultProgress(), tutorialComplete: true };
  CHAPTER_KEYS.forEach((key, i) => {
    p[key] = i < level;
  });
  return p;
}

// Fake Python_Runner. run() records the code, goes to "running", and returns
// a promise the test settles with finish().
function makeRunner() {
  return {
    status: "ready",
    onStatusChange: null,
    calls: [],
    runs: [],
    run(code) {
      this.calls.push(code);
      let settle;
      const promise = new Promise((resolve, reject) => {
        settle = { resolve, reject };
      });
      this.runs.push(settle);
      this.setStatus("running");
      return promise;
    },
    restart() {
      return Promise.resolve();
    },
    setStatus(next) {
      this.status = next;
      if (typeof this.onStatusChange === "function") this.onStatusChange(next);
    },
    // Ends run i like the real runner: back to "ready", then resolve.
    finish(i, stdout) {
      this.setStatus("ready");
      this.runs[i].resolve({ stdout });
    },
  };
}

// Lets promise handlers run (microtasks only, no timers).
async function flush() {
  for (let i = 0; i < 10; i += 1) await null;
}

// Mounts a Desktop on the fake DOM with a fake runner, a fake Puzzle_Dialog,
// and an announce spy.
function fixture(progress) {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live; // the shared Unlock_Dialog looks up #live-region
  globalThis.document = doc;
  const root = doc.createElement("div");
  const runner = makeRunner();
  const announced = [];
  const hooks = [];
  const puzzleCalls = [];
  let stored = structuredClone(progress);
  const desktop = mountDesktop(root, {
    doc,
    progress: structuredClone(progress),
    runner,
    loadProgress: () => structuredClone(stored),
    saveProgress: (p) => {
      stored = structuredClone(p);
    },
    playSuccessChime: () => {},
    screen: () => ({ width: 1280, height: 720 }),
    announce: (text) => announced.push(text),
    openPuzzleDialog: (o) => {
      puzzleCalls.push(o);
      return { close() {} };
    },
    onDialogOpen: () => hooks.push("onDialogOpen"),
    onDialogClose: () => hooks.push("onDialogClose"),
  });
  return { doc, desktop, runner, announced, hooks, puzzleCalls };
}

// Runs `fn` with mocked setTimeout and always tears the Desktop down.
const withDesktop = (progress, fn) => async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const f = fixture(progress);
  try {
    await fn(f);
  } finally {
    f.desktop.destroy();
    applyCalmMode(false);
    mock.timers.reset();
  }
};

const cls = (name) => (e) => (e.className || "").split(/\s+/).includes(name);
const windowIds = (f) => Object.keys(f.desktop.wm.getState().windows).sort();
const windowEl = (f, id) => f.desktop.element.querySelector(`div.window[data-window-id="${id}"]`);
const dialogCount = (f) => f.desktop.dialogLayer.querySelectorAll(".unlock-dialog").length;
const endingBEl = (f) => f.desktop.element.find(cls("ending-b"));
const noteId = (note) => `note:${note.fileName}`;
const SCRATCHPAD_ID = "app:scratchpad";
const tryItButton = (f, note) => windowEl(f, noteId(note)).querySelector("button.python-note__try");
const codeBox = (f) => windowEl(f, SCRATCHPAD_ID).querySelector("textarea.scratchpad__code-box");
const outputArea = (f) => windowEl(f, SCRATCHPAD_ID).querySelector("pre.scratchpad__output");

// The Note whose window is open before the dialog, and the Note opened during it.
const OPEN_NOTE = PYTHON_NOTES[0];
const OTHER_NOTE = PYTHON_NOTES[1];

// Each kind of Desktop_Dialog: the Progress it needs and how to open it.
const DIALOGS = [
  {
    name: "Puzzle_Dialog (locked messages.db)",
    progress: progressAt(1),
    open(f) {
      assert.equal(f.desktop.openFile("messages.db").kind, "puzzle");
      assert.equal(f.puzzleCalls.length, 1);
    },
  },
  {
    name: "Not_Available_Dialog (unknown id)",
    progress: progressAt(1),
    open(f) {
      assert.equal(f.desktop.openFile("nope.bin").kind, "unavailable");
      assert.equal(dialogCount(f), 1);
    },
  },
  {
    name: "Not_Available_Dialog (locked Note)",
    progress: progressAt(1),
    open(f) {
      const locked = PYTHON_NOTES[2];
      assert.deepEqual(f.desktop.openFile(locked.fileName), {
        kind: "note", fileId: locked.fileName, status: "locked",
      });
      assert.equal(dialogCount(f), 1);
    },
  },
  {
    name: "Ending_Choice_Dialog (send_evidence.exe)",
    progress: progressAt(6),
    open(f) {
      assert.equal(f.desktop.openFile("send_evidence.exe").kind, "ending");
      assert.equal(dialogCount(f), 1);
    },
  },
  {
    name: "Ending_B_Screen",
    progress: progressAt(6),
    open(f) {
      f.desktop.openFile("send_evidence.exe");
      f.desktop.dialogLayer
        .querySelectorAll("button.unlock-dialog__choice")
        .find((b) => b.textContent === CHOICE_CLOSE)
        .dispatch("click");
      mock.timers.tick(SIGN_IN_HOLD_MS);
      assert.ok(endingBEl(f), "the Ending_B_Screen is shown");
      // Only the Ending_B_Screen is open: no Unlock_Dialog is left.
      assert.equal(dialogCount(f), 0);
    },
  },
];

// Opens the dialog and checks that the Desktop reported it. Ending_B first
// opens and closes the Ending_Choice_Dialog, then reports the screen.
function openDialog(f, kind) {
  const before = f.hooks.length;
  kind.open(f);
  const expected = kind.name === "Ending_B_Screen"
    ? ["onDialogOpen", "onDialogClose", "onDialogOpen"]
    : ["onDialogOpen"];
  assert.deepEqual(f.hooks.slice(before), expected, "the Desktop reported the dialog");
}

// The Python Notes requests a player can make while the dialog is open.
function requestEverything(f) {
  f.desktop.openApp("pythonNotes");
  assert.deepEqual(f.desktop.openFile(OTHER_NOTE.fileName), {
    kind: "note", fileId: OTHER_NOTE.fileName, status: "unlocked",
  });
  f.desktop.openFile(OPEN_NOTE.fileName); // already open: not even focused
  tryItButton(f, OPEN_NOTE).dispatch("click");
}

for (const kind of DIALOGS) {
  test(
    `${kind.name}: the Python Notes app, a Note, and the Scratchpad open no window`,
    withDesktop(kind.progress, async (f) => {
      f.desktop.openFile(OPEN_NOTE.fileName);
      assert.deepEqual(windowIds(f), [noteId(OPEN_NOTE)]);

      openDialog(f, kind);
      const ids = windowIds(f);
      const focused = f.desktop.wm.getState().focusedId;
      const mark = f.announced.length;

      requestEverything(f);
      await flush();

      assert.deepEqual(windowIds(f), ids, "no window opened");
      assert.equal(windowEl(f, SCRATCHPAD_ID), null, "no Scratchpad element");
      assert.equal(windowEl(f, "app:pythonNotes"), null, "no Notes_Folder_Window element");
      assert.equal(windowEl(f, noteId(OTHER_NOTE)), null, "no new Note_Window element");
      assert.equal(f.desktop.wm.getState().focusedId, focused, "no window took focus");
      assert.equal(f.hooks.at(-1), "onDialogOpen", "the dialog stayed open");
      assert.deepEqual(f.announced.slice(mark), [], "no announcement while the dialog is open");
    }),
  );

  test(
    `${kind.name}: "Try it" changes no Code_Box and the Scratchpad stays silent`,
    withDesktop(kind.progress, async (f) => {
      // Before the dialog: Note_Window, then the Scratchpad through "Try it".
      f.desktop.openFile(OPEN_NOTE.fileName);
      tryItButton(f, OPEN_NOTE).dispatch("click");
      assert.deepEqual(windowIds(f), [noteId(OPEN_NOTE), SCRATCHPAD_ID].sort());
      assert.equal(codeBox(f).value, OPEN_NOTE.exampleCode.join("\n"), "Try it works before the dialog");
      // The Scratchpad announces through the Desktop announce before the dialog.
      assert.ok(f.announced.includes(STATUS_TEXT.ready), "the ready status was announced");

      // The player's own code, then a run that is still in flight.
      const mine = 'print("mine")';
      codeBox(f).value = mine;
      windowEl(f, SCRATCHPAD_ID).querySelector("button.scratchpad__run").dispatch("click");
      assert.deepEqual(f.runner.calls, [mine]);

      openDialog(f, kind);
      const ids = windowIds(f);
      const focused = f.desktop.wm.getState().focusedId;
      const mark = f.announced.length;

      requestEverything(f);
      assert.equal(codeBox(f).value, mine, "Try it changed no Code_Box");

      // The run finishes and the runner status changes while the dialog is open.
      f.runner.finish(0, "mine\n");
      await flush();
      f.runner.setStatus("loading");
      f.runner.setStatus("load-error");
      f.runner.setStatus("ready");
      await flush();

      // The Run_Result was applied (not stale), yet nothing was announced.
      assert.equal(outputArea(f).textContent, "mine\n");
      assert.deepEqual(f.announced.slice(mark), [], "no Live_Region announcement");
      assert.equal(codeBox(f).value, mine);
      assert.deepEqual(windowIds(f), ids, "no window opened");
      assert.equal(f.desktop.wm.getState().focusedId, focused, "no window took focus");
      assert.deepEqual(f.runner.calls, [mine], "no new run started");
      assert.equal(f.hooks.at(-1), "onDialogOpen", "the dialog stayed open");
    }),
  );
}
