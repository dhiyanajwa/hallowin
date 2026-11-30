// Desktop openFile for the seven Note_File_Names (R5.8 to R5.10, R12.2i).
// routeOpen is imported directly by the Desktop, so "without routeOpen" is
// observed through its side effects: for a Note_File_Name routeOpen returns
// { kind: "unavailable" }, which would open the plain "Not available yet"
// dialog without a prerequisite line. A note open must return { kind: "note" }
// and show no such dialog, no puzzle, and no story-file window.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { mountDesktop } from "../src/os/desktop.js";
import { defaultProgress } from "../src/game/progress.js";
import { routeOpen, listStoryFiles } from "../src/game/files.js";
import { PYTHON_NOTES, getNote } from "../src/game/pythonNotesCatalog.js";
import { renderNoteWindow } from "../src/apps/pythonNotes.js";
import { CHAPTER1_PUZZLE, DIARY_LINES } from "../src/chapters/chapter1.js";
import { applyCalmMode } from "../src/os/controls.js";
import { makeDoc } from "./fakeDom.js";

const CHAPTER_KEYS = [
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
];

// Progress at a Chapter_Level, with or without Tutorial_Done.
function progressAt(level, tutorialComplete = true) {
  const p = { ...defaultProgress(), tutorialComplete };
  CHAPTER_KEYS.forEach((key, i) => {
    p[key] = i < level;
  });
  return p;
}

// Mounts a Desktop on the fake DOM. Records puzzle dialogs, story Notes
// renders, Note_Window renders (through the real renderer), and dialog hooks.
function fixture(progress) {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live; // the shared Unlock_Dialog looks up #live-region
  globalThis.document = doc;
  const root = doc.createElement("div");
  const puzzleCalls = [];
  const notesCalls = [];
  const noteWindowCalls = [];
  const hooks = [];
  const runner = new Proxy({}, { get: () => () => {} });
  const desktop = mountDesktop(root, {
    doc,
    progress: structuredClone(progress),
    runner,
    loadProgress: () => structuredClone(progress),
    saveProgress: () => {},
    playSuccessChime: () => {},
    screen: () => ({ width: 1280, height: 720 }),
    openPuzzleDialog: (o) => {
      puzzleCalls.push(o);
      return { close() {} };
    },
    renderers: {
      notes: (_el, ctx) => notesCalls.push(ctx),
      noteWindow: (el, ctx) => {
        noteWindowCalls.push(ctx);
        return renderNoteWindow(el, ctx);
      },
    },
    onDialogOpen: () => hooks.push("onDialogOpen"),
    onDialogClose: () => hooks.push("onDialogClose"),
  });
  return { doc, desktop, puzzleCalls, notesCalls, noteWindowCalls, hooks };
}

// Runs `fn` with mocked setTimeout and always tears the Desktop down.
const withDesktop = (progress, fn) => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const f = fixture(progress);
  try {
    fn(f);
  } finally {
    f.desktop.destroy();
    applyCalmMode(false);
    mock.timers.reset();
  }
};

const windowIds = (f) => Object.keys(f.desktop.wm.getState().windows);
const dialogs = (f) => f.desktop.dialogLayer.querySelectorAll(".unlock-dialog");
const inDialog = (f, sel) => f.desktop.dialogLayer.querySelector(sel);
const windowEl = (f, id) => f.desktop.element.querySelector(`div.window[data-window-id="${id}"]`);

// The first Progress at which each Note is unlocked, and the last at which it is locked.
const unlockedAt = (note) => progressAt(note.unlockChapter, true);
const lockedAt = (note) => (note.unlockChapter === 0 ? progressAt(0, false) : progressAt(note.unlockChapter - 1, true));

test("routeOpen alone would send every Note_File_Name to the plain unavailable path", () => {
  // This is what openFile must not do for a Note (R5.8): it is the baseline the
  // tests below tell apart by result kind and by the missing dialog.
  for (const note of PYTHON_NOTES) {
    assert.deepEqual(routeOpen(note.fileName, progressAt(6)), { kind: "unavailable", fileId: note.fileName });
  }
});

for (const note of PYTHON_NOTES) {
  test(`unlocked ${note.fileName} opens its Note_Window, then focuses it, without routeOpen`, () => {
    withDesktop(unlockedAt(note), (f) => {
      const id = `note:${note.fileName}`;
      const result = f.desktop.openFile(note.fileName);
      assert.deepEqual(result, { kind: "note", fileId: note.fileName, status: "unlocked" });
      assert.deepEqual(windowIds(f), [id]);
      const state = f.desktop.wm.getState();
      assert.equal(state.windows[id].title, note.fileName);
      assert.equal(state.focusedId, id);
      assert.equal(f.noteWindowCalls.length, 1);
      assert.equal(f.noteWindowCalls[0].note, getNote(note.fileName));
      const title = windowEl(f, id).querySelector("p.python-note__title");
      assert.equal(title.textContent, note.title);
      // No routeOpen side effect: no unavailable dialog, no puzzle, no story window.
      assert.equal(dialogs(f).length, 0);
      assert.deepEqual(f.puzzleCalls, []);
      assert.deepEqual(f.notesCalls, []);
      assert.deepEqual(f.hooks, []);

      // A second open focuses the same window and renders nothing new (R5.8).
      f.desktop.openApp("explorer");
      assert.equal(f.desktop.wm.getState().focusedId, "app:explorer");
      const again = f.desktop.openFile(note.fileName);
      assert.deepEqual(again, { kind: "note", fileId: note.fileName, status: "unlocked" });
      assert.deepEqual(windowIds(f).sort(), ["app:explorer", id].sort());
      assert.equal(f.desktop.wm.getState().focusedId, id);
      assert.equal(f.noteWindowCalls.length, 1);
      assert.equal(dialogs(f).length, 0);
      assert.deepEqual(f.puzzleCalls, []);
    });
  });

  test(`locked ${note.fileName} opens the Not_Available_Dialog with the exact texts and no Note_Window`, () => {
    withDesktop(lockedAt(note), (f) => {
      const result = f.desktop.openFile(note.fileName);
      assert.deepEqual(result, { kind: "note", fileId: note.fileName, status: "locked" });
      assert.equal(dialogs(f).length, 1);
      assert.equal(inDialog(f, ".unlock-dialog__title").textContent, "Not available yet");
      assert.equal(inDialog(f, ".unlock-dialog__message").textContent, `${note.fileName} is not available yet.`);
      // The prerequisite line is what the plain routeOpen path would not show.
      assert.equal(inDialog(f, ".unlock-dialog__prerequisite").textContent, "Solve a puzzle to unlock.");
      const close = inDialog(f, "button.unlock-dialog__close");
      assert.equal(close.textContent, "Close");
      assert.deepEqual(windowIds(f), []);
      assert.deepEqual(f.noteWindowCalls, []);
      assert.deepEqual(f.puzzleCalls, []); // no puzzle starts (R3.10)
      assert.deepEqual(f.notesCalls, []);
      assert.deepEqual(f.hooks, ["onDialogOpen"]);

      close.dispatch("click");
      assert.equal(dialogs(f).length, 0);
      assert.deepEqual(f.hooks, ["onDialogOpen", "onDialogClose"]);
      assert.deepEqual(windowIds(f), []);
    });
  });
}

test("without Tutorial_Done every Note is locked, even at Chapter_Level 6", () => {
  for (const note of PYTHON_NOTES) {
    withDesktop(progressAt(6, false), (f) => {
      const result = f.desktop.openFile(note.fileName);
      assert.deepEqual(result, { kind: "note", fileId: note.fileName, status: "locked" });
      assert.equal(inDialog(f, ".unlock-dialog__message").textContent, `${note.fileName} is not available yet.`);
      assert.equal(inDialog(f, ".unlock-dialog__prerequisite").textContent, "Solve a puzzle to unlock.");
      assert.deepEqual(windowIds(f), []);
    });
  }
});

test("at Chapter_Level 6 all seven Note_Windows open side by side", () => {
  withDesktop(progressAt(6), (f) => {
    for (const note of PYTHON_NOTES) f.desktop.openFile(note.fileName);
    assert.deepEqual(windowIds(f).sort(), PYTHON_NOTES.map((n) => `note:${n.fileName}`).sort());
    assert.equal(f.noteWindowCalls.length, 7);
    assert.equal(dialogs(f).length, 0);
    assert.deepEqual(f.puzzleCalls, []);
  });
});

test("thoughts.txt keeps its result and opens the Thoughts_Window", () => {
  for (const progress of [progressAt(0, false), progressAt(6)]) {
    withDesktop(progress, (f) => {
      const result = f.desktop.openFile("thoughts.txt");
      assert.deepEqual(result, { kind: "thoughts", fileId: "thoughts.txt" });
      assert.deepEqual(windowIds(f), ["file:thoughts.txt"]);
      assert.equal(dialogs(f).length, 0);
      assert.deepEqual(f.noteWindowCalls, []);
    });
  }
});

test("locked mira_diary.txt keeps its puzzle route and opens the Chapter 1 puzzle", () => {
  for (const tutorial of [true, false]) {
    withDesktop(progressAt(0, tutorial), (f) => {
      const result = f.desktop.openFile("mira_diary.txt");
      assert.deepEqual(result, { kind: "puzzle", puzzleId: "chapter1", fileId: "mira_diary.txt" });
      assert.equal(f.puzzleCalls.length, 1);
      assert.equal(f.puzzleCalls[0].definition, CHAPTER1_PUZZLE);
      assert.deepEqual(windowIds(f), []);
      assert.deepEqual(f.noteWindowCalls, []);
      assert.equal(dialogs(f).length, 0);
    });
  }
});

test("unlocked mira_diary.txt keeps its notes route and opens the diary window", () => {
  withDesktop(progressAt(1), (f) => {
    const result = f.desktop.openFile("mira_diary.txt");
    assert.deepEqual(result, { kind: "notes", fileId: "mira_diary.txt" });
    assert.deepEqual(windowIds(f), ["file:mira_diary.txt"]);
    assert.equal(f.notesCalls.length, 1);
    assert.deepEqual(f.notesCalls[0].lines, DIARY_LINES);
    assert.deepEqual(f.puzzleCalls, []);
    assert.deepEqual(f.noteWindowCalls, []);
    assert.equal(dialogs(f).length, 0);
  });
});

test("every Story_File returns exactly the routeOpen result at every Chapter_Level", () => {
  for (let level = 0; level <= 6; level += 1) {
    for (const tutorial of [true, false]) {
      const progress = progressAt(level, tutorial);
      for (const file of listStoryFiles(progress)) {
        withDesktop(progress, (f) => {
          assert.deepEqual(f.desktop.openFile(file.id), routeOpen(file.id, progress), `${file.id} at ${level}`);
          assert.deepEqual(f.noteWindowCalls, []);
        });
      }
    }
  }
});

test("an unknown id and Note_File_Name near misses keep the plain unavailable dialog", () => {
  const ids = ["nope.txt", "01_print", "01_PRINT.txt", " 01_print.txt", "08_classes.txt", "__proto__", "constructor"];
  for (const id of ids) {
    withDesktop(progressAt(6), (f) => {
      const result = f.desktop.openFile(id);
      assert.deepEqual(result, { kind: "unavailable", fileId: id });
      assert.deepEqual(result, routeOpen(id, progressAt(6)));
      assert.equal(dialogs(f).length, 1);
      assert.equal(inDialog(f, ".unlock-dialog__title").textContent, "Not available yet");
      assert.equal(inDialog(f, ".unlock-dialog__message").textContent, `${id} is not available yet.`);
      assert.equal(inDialog(f, ".unlock-dialog__prerequisite"), null);
      assert.deepEqual(windowIds(f), []);
      assert.deepEqual(f.noteWindowCalls, []);
      assert.deepEqual(f.puzzleCalls, []);
    });
  }
});
