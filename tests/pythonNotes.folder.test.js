// Notes_Folder_Window tests on the fake DOM.
// Section 1 (task 8.2): the renderer `renderPythonNotes` of src/apps/pythonNotes.js.
// Section 2 (task 10.3): Desktop cases are appended at the end of this file.
// Expected strings are written literally from the requirements.
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderPythonNotes } from "../src/apps/pythonNotes.js";
import { PYTHON_NOTES } from "../src/game/pythonNotesCatalog.js";
import { defaultProgress } from "../src/game/progress.js";
import { makeDoc, keyEvent } from "./fakeDom.js";

// ---------------------------------------------------------------------------
// Shared helpers (reusable by the Desktop cases below).
// ---------------------------------------------------------------------------

// Requirement 1.1: file names and titles in catalog order.
const EXPECTED_NOTES = [
  ["01_print.txt", "print() shows text"],
  ["02_variables.txt", "Variables store values"],
  ["03_slicing.txt", "Strings and slicing"],
  ["04_lists.txt", "Lists and indexing"],
  ["05_loops.txt", "for loops"],
  ["06_if_else.txt", "if and else"],
  ["07_functions.txt", "Functions and return"],
];
const FILE_NAMES = EXPECTED_NOTES.map(([name]) => name);

// A Progress at a Chapter_Level, with or without Tutorial_Done.
function progressAt(level, tutorial) {
  const p = { ...defaultProgress(), tutorialComplete: tutorial };
  for (let n = 1; n <= 6; n += 1) p[`chapter${n}Complete`] = n <= level;
  return p;
}

// Independent oracle of the Requirement 2.1 table: note index i (0..6).
function expectUnlocked(i, level, tutorial) {
  return tutorial === true && level >= i;
}

// Renders the folder with recording callbacks.
function fixture(progress) {
  const doc = makeDoc();
  const host = doc.createElement("div");
  doc.body.append(host);
  const opened = [];
  const locked = [];
  const view = renderPythonNotes(host, {
    progress,
    onOpenNote: (fileName) => opened.push(fileName),
    onLockedNote: (fileName, rowEl) => locked.push({ fileName, rowEl }),
    announce: () => {},
    doc,
  });
  const listbox = () => host.querySelector('[role="listbox"]');
  const rows = () => host.querySelectorAll('[role="option"]');
  return { doc, host, view, opened, locked, listbox, rows };
}

// Visible text pieces of an element tree (textContent of every node).
function textPieces(el) {
  return [el, ...el.descendants()].map((n) => n.textContent).filter((t) => t !== "");
}

function visibleText(el) {
  return textPieces(el).join(" ");
}

function isSvg(el) {
  return String(el.tagName).toLowerCase() === "svg";
}

// True when two node lists hold the same nodes (by identity) in the same order.
function sameNodes(a, b) {
  return a.length === b.length && a.every((n, i) => n === b[i]);
}

// Rows currently in the Tab order.
function tabbable(rows) {
  return rows.filter((r) => r.tabIndex === 0);
}

const LEVELS = [0, 1, 2, 3, 4, 5, 6];

// ---------------------------------------------------------------------------
// Section 1: renderer cases (task 8.2).
// ---------------------------------------------------------------------------

test("the listbox has the accessible name Python Notes", () => {
  const f = fixture(progressAt(0, false));
  const lb = f.listbox();
  assert.ok(lb, "a role=listbox element exists");
  assert.equal(lb.getAttribute("aria-label"), "Python Notes");
  // The rows are the listbox's children.
  assert.ok(sameNodes(lb.children, f.rows()));
});

for (const tutorial of [true, false]) {
  for (const level of LEVELS) {
    const label = `level ${level}, ${tutorial ? "with" : "without"} Tutorial_Done`;

    test(`${label}: seven rows in catalog order`, () => {
      const f = fixture(progressAt(level, tutorial));
      const rows = f.rows();
      assert.equal(rows.length, 7);
      assert.deepEqual(rows.map((r) => r.dataset.fileName), FILE_NAMES);
      // Each row shows its Note_File_Name.
      rows.forEach((r, i) => assert.ok(textPieces(r).includes(FILE_NAMES[i])));
    });

    test(`${label}: row status, text, and accessible names`, () => {
      const f = fixture(progressAt(level, tutorial));
      f.rows().forEach((row, i) => {
        const [fileName, title] = EXPECTED_NOTES[i];
        const pieces = textPieces(row);
        const padlocks = row.descendants().filter(isSvg);
        if (expectUnlocked(i, level, tutorial)) {
          assert.ok(pieces.includes(title), `${fileName} shows its title`);
          assert.ok(pieces.includes("Unlocked"), `${fileName} shows Unlocked`);
          assert.ok(!pieces.includes("Solve a puzzle to unlock."));
          assert.equal(padlocks.length, 0, `${fileName} has no padlock`);
          assert.equal(row.getAttribute("aria-label"), `${fileName}, ${title}, unlocked`);
        } else {
          assert.ok(pieces.includes("Solve a puzzle to unlock."), `${fileName} shows the lock text`);
          assert.ok(!pieces.includes("Unlocked"));
          assert.equal(padlocks.length, 1, `${fileName} has one padlock`);
          assert.equal(padlocks[0].getAttribute("aria-hidden"), "true");
          assert.equal(
            row.getAttribute("aria-label"),
            `${fileName}, locked. Solve a puzzle to unlock.`
          );
        }
      });
    });

    test(`${label}: locked rows hold no Note content`, () => {
      const f = fixture(progressAt(level, tutorial));
      f.rows().forEach((row, i) => {
        if (expectUnlocked(i, level, tutorial)) return;
        const note = PYTHON_NOTES[i];
        assert.equal(note.fileName, FILE_NAMES[i]);
        const content = [
          note.title,
          ...note.explanation,
          ...note.exampleCode,
          note.exampleCode.join("\n"),
          ...note.exampleOutput,
          note.exampleOutput.join("\n"),
          note.tryItLine,
          note.closingLine,
        ];
        // Text the row shows or names, with the allowed Note_File_Name removed.
        const pieces = [...textPieces(row), row.getAttribute("aria-label") || ""];
        const rest = pieces.map((t) => t.split(note.fileName).join("")).join("\n");
        for (const item of content) {
          const s = item.trim();
          if (s.length >= 3) {
            assert.ok(!rest.includes(s), `${note.fileName} row must not contain ${JSON.stringify(s)}`);
          } else {
            // Very short output lines ("l", "3") are checked as whole text pieces.
            assert.ok(!pieces.some((p) => p.trim() === s), `${note.fileName} row shows ${JSON.stringify(s)}`);
          }
        }
      });
    });

    test(`${label}: exactly one row in the Tab order`, () => {
      const f = fixture(progressAt(level, tutorial));
      const rows = f.rows();
      assert.equal(tabbable(rows).length, 1);
      assert.equal(rows[0].tabIndex, 0);
      // Nothing else inside the folder is tabbable.
      const others = f.view.element.descendants().filter((e) => !rows.includes(e));
      assert.ok(others.every((e) => e.tabIndex !== 0));
    });
  }
}

test("folder element is placed in the content element", () => {
  const f = fixture(progressAt(2, true));
  assert.ok(f.host.children.includes(f.view.element));
  assert.ok(f.view.element.contains(f.listbox()));
});

// Keyboard model: one column of seven rows.
// ArrowLeft and ArrowRight keep the row, as in the one-column File_Explorer list.
const KEY_CASES = [
  ["ArrowDown", (i) => Math.min(i + 1, 6)],
  ["ArrowUp", (i) => Math.max(i - 1, 0)],
  ["ArrowRight", (i) => i],
  ["ArrowLeft", (i) => i],
  ["Home", () => 0],
  ["End", () => 6],
];

for (const [key, expected] of KEY_CASES) {
  test(`${key} moves selection and focus from every row`, () => {
    for (let start = 0; start < 7; start += 1) {
      const f = fixture(progressAt(3, true));
      const rows = f.rows();
      f.view.focusRow(FILE_NAMES[start]);
      assert.equal(f.doc.activeElement, rows[start]);
      const e = rows[start].dispatch("keydown", keyEvent(key));
      const want = expected(start);
      assert.equal(e.defaultPrevented, true, `${key} is handled`);
      assert.equal(f.doc.activeElement, rows[want], `${key} from ${start} focuses ${want}`);
      assert.ok(sameNodes(tabbable(rows), [rows[want]]), `only row ${want} is tabbable`);
      rows.forEach((r, i) =>
        assert.equal(r.getAttribute("aria-selected"), i === want ? "true" : "false")
      );
      assert.deepEqual(f.opened, []);
      assert.deepEqual(f.locked, []);
    }
  });
}

test("arrow walk down and up keeps one tabbable row", () => {
  const f = fixture(progressAt(6, true));
  const rows = f.rows();
  rows[0].focus();
  for (let i = 0; i < 6; i += 1) f.doc.activeElement.dispatch("keydown", keyEvent("ArrowDown"));
  assert.equal(f.doc.activeElement, rows[6]);
  for (let i = 0; i < 3; i += 1) f.doc.activeElement.dispatch("keydown", keyEvent("ArrowUp"));
  assert.equal(f.doc.activeElement, rows[3]);
  assert.ok(sameNodes(tabbable(rows), [rows[3]]));
});

test("a single click selects a row and activates nothing", () => {
  const f = fixture(progressAt(1, true));
  const rows = f.rows();
  for (const i of [1, 5]) {
    rows[i].dispatch("click");
    assert.ok(sameNodes(tabbable(rows), [rows[i]]));
    rows.forEach((r, j) => assert.equal(r.getAttribute("aria-selected"), j === i ? "true" : "false"));
  }
  assert.deepEqual(f.opened, []);
  assert.deepEqual(f.locked, []);
});

test("Enter on an unlocked row calls onOpenNote with its file name", () => {
  const f = fixture(progressAt(2, true));
  const rows = f.rows();
  rows[2].focus();
  const e = rows[2].dispatch("keydown", keyEvent("Enter"));
  assert.equal(e.defaultPrevented, true);
  assert.deepEqual(f.opened, ["03_slicing.txt"]);
  assert.deepEqual(f.locked, []);
  assert.equal(rows[2].getAttribute("aria-selected"), "true");
});

test("Enter on a locked row calls onLockedNote with its file name and row", () => {
  const f = fixture(progressAt(2, true));
  const rows = f.rows();
  rows[3].focus();
  const e = rows[3].dispatch("keydown", keyEvent("Enter"));
  assert.equal(e.defaultPrevented, true);
  assert.deepEqual(f.opened, []);
  assert.equal(f.locked.length, 1);
  assert.equal(f.locked[0].fileName, "04_lists.txt");
  assert.equal(f.locked[0].rowEl, rows[3]);
});

test("double click activates unlocked and locked rows", () => {
  const f = fixture(progressAt(0, true));
  const rows = f.rows();
  rows[0].dispatch("dblclick");
  rows[6].dispatch("dblclick");
  assert.deepEqual(f.opened, ["01_print.txt"]);
  assert.equal(f.locked.length, 1);
  assert.equal(f.locked[0].fileName, "07_functions.txt");
  assert.equal(f.locked[0].rowEl, rows[6]);
});

test("without Tutorial_Done every activation goes to onLockedNote", () => {
  const f = fixture(progressAt(6, false));
  const rows = f.rows();
  rows.forEach((r) => r.dispatch("keydown", keyEvent("Enter")));
  assert.deepEqual(f.opened, []);
  assert.deepEqual(f.locked.map((l) => l.fileName), FILE_NAMES);
  f.locked.forEach((l, i) => assert.equal(l.rowEl, rows[i]));
});

test("other keys are not handled and change nothing", () => {
  const f = fixture(progressAt(3, true));
  const rows = f.rows();
  f.view.focusRow("02_variables.txt");
  const e = rows[1].dispatch("keydown", keyEvent("a"));
  assert.equal(e.defaultPrevented, false);
  assert.equal(f.doc.activeElement, rows[1]);
  assert.deepEqual(f.opened, []);
  assert.deepEqual(f.locked, []);
});

test("update unlocks a row in place without moving focus", () => {
  const f = fixture(progressAt(0, true));
  const listBefore = f.listbox();
  const before = f.rows();
  const childrenBefore = before.map((r) => r.children.slice());
  f.view.focusRow("02_variables.txt");
  assert.equal(before[1].getAttribute("aria-label"), "02_variables.txt, locked. Solve a puzzle to unlock.");

  f.view.update(progressAt(1, true));

  const after = f.rows();
  assert.equal(f.listbox(), listBefore, "same listbox element");
  assert.equal(after.length, 7);
  after.forEach((r, i) => assert.equal(r, before[i], `row ${i} is the same element`));
  assert.equal(f.doc.activeElement, before[1], "focus stays on the updated row");
  assert.ok(sameNodes(tabbable(after), [before[1]]));
  assert.equal(before[1].getAttribute("aria-selected"), "true");

  const row = after[1];
  const pieces = textPieces(row);
  assert.ok(pieces.includes("Variables store values"));
  assert.ok(pieces.includes("Unlocked"));
  assert.ok(!pieces.includes("Solve a puzzle to unlock."));
  assert.equal(row.descendants().filter(isSvg).length, 0);
  assert.equal(row.getAttribute("aria-label"), "02_variables.txt, Variables store values, unlocked");

  // Unchanged rows are not rewritten.
  [0, 2, 3, 4, 5, 6].forEach((i) =>
    assert.ok(sameNodes(after[i].children, childrenBefore[i]), `row ${i} children unchanged`)
  );
  assert.deepEqual(f.opened, []);
  assert.deepEqual(f.locked, []);
});

test("update keeps focus outside the folder where it is", () => {
  const f = fixture(progressAt(2, true));
  const outside = f.doc.createElement("button");
  f.doc.body.append(outside);
  outside.focus();
  f.view.update(progressAt(5, true));
  assert.equal(f.doc.activeElement, outside);
  const lockedNames = f.rows().filter((r) => r.getAttribute("aria-label").endsWith(", locked. Solve a puzzle to unlock."));
  assert.deepEqual(lockedNames.map((r) => r.dataset.fileName), ["07_functions.txt"]);
  assert.equal(tabbable(f.rows()).length, 1);
});

test("update to every level matches a fresh render", () => {
  const f = fixture(progressAt(0, false));
  for (const tutorial of [false, true]) {
    for (const level of LEVELS) {
      f.view.update(progressAt(level, tutorial));
      const fresh = fixture(progressAt(level, tutorial));
      const names = (rows) => rows.map((r) => r.getAttribute("aria-label"));
      assert.deepEqual(names(f.rows()), names(fresh.rows()));
      assert.deepEqual(
        f.rows().map((r) => visibleText(r)),
        fresh.rows().map((r) => visibleText(r))
      );
    }
  }
});

test("update with the same status rewrites no row", () => {
  const f = fixture(progressAt(3, true));
  const childrenBefore = f.rows().map((r) => r.children.slice());
  f.view.update(progressAt(3, true));
  f.rows().forEach((r, i) => assert.ok(sameNodes(r.children, childrenBefore[i])));
});

// ---------------------------------------------------------------------------
// Section 2: Desktop cases (task 10.3) go below this line.
// ---------------------------------------------------------------------------

// Imports for Section 2 only (import declarations are hoisted).
import { mock } from "node:test";
import { mountDesktop } from "../src/os/desktop.js";
import { applyCalmMode } from "../src/os/controls.js";
import { CHAPTER1_PUZZLE } from "../src/chapters/chapter1.js";
import { CHAPTER2_PUZZLE, CHAPTER2_SIGNATURE } from "../src/chapters/chapter2.js";

const FOLDER_ID = "app:pythonNotes";

// Runner whose next run() outcome is set per test.
function makeDesktopRunner() {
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

// Runner that records any property access, for "no puzzle starts" checks.
function makeSpyRunner(calls) {
  return new Proxy({}, { get: (_, name) => { calls.push(String(name)); return () => {}; } });
}

// Mounts the real Desktop on a fake DOM with a fake store.
function desktopFixture({ progress, runner = makeDesktopRunner() }) {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live; // live region used by announce and openUnlockDialog
  globalThis.document = doc;
  const root = doc.createElement("div");
  let stored = structuredClone(progress);
  const saves = [];
  const desktop = mountDesktop(root, {
    doc,
    progress: structuredClone(progress),
    runner,
    loadProgress: () => structuredClone(stored),
    saveProgress: (p) => {
      saves.push(p);
      stored = structuredClone(p);
    },
    playSuccessChime: () => {},
    screen: () => ({ width: 1280, height: 720 }),
  });
  return { doc, desktop, runner, saves };
}

// Runs `fn` with mocked setTimeout and always tears the Desktop down.
const withDesktop = (opts, fn) => async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const f = desktopFixture(opts);
  try {
    await fn(f);
  } finally {
    f.desktop.destroy();
    applyCalmMode(false);
    mock.timers.reset();
  }
};

const hasClass = (name) => (e) => (e.className || "").split(/\s+/).includes(name);
const inDialog = (f, name) => f.desktop.dialogLayer.find(hasClass(name));
const openDialogs = (f) => f.desktop.dialogLayer.querySelectorAll(".unlock-dialog").length;
const openWindowIds = (f) => Object.keys(f.desktop.wm.getState().windows);
const noteWindowIds = (f) => openWindowIds(f).filter((id) => id.startsWith("note:"));
const windowOf = (f, id) => f.desktop.element.querySelector(`div.window[data-window-id="${id}"]`);
const folderRows = (f) => windowOf(f, FOLDER_ID).querySelectorAll('[role="option"]');
const flushAll = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

// [className, text] of each part of the dialog content, in order.
function unavailableParts(f) {
  const body = inDialog(f, "unlock-dialog__body");
  return body.children[0].children.map((e) => [e.className, e.textContent]);
}

// Opens the Notes_Folder_Window and returns its rows.
function openFolder(f) {
  f.desktop.openApp("pythonNotes");
  assert.ok(openWindowIds(f).includes(FOLDER_ID), "the Notes_Folder_Window is open");
  const rows = folderRows(f);
  assert.equal(rows.length, 7);
  return rows;
}

const LOCKED_LABEL = (fileName) => `${fileName}, locked. Solve a puzzle to unlock.`;

// Each way of activating a row and each way of closing the dialog.
const ACTIVATIONS = [
  ["Enter", (row) => row.dispatch("keydown", keyEvent("Enter"))],
  ["double click", (row) => row.dispatch("dblclick")],
];
const CLOSERS = [
  ["the Close button", (f) => inDialog(f, "unlock-dialog__close").dispatch("click")],
  ["Escape", (f) => inDialog(f, "unlock-dialog").dispatch("keydown", keyEvent("Escape"))],
];

for (const [how, activate] of ACTIVATIONS) {
  for (const [closeHow, closeDialog] of CLOSERS) {
    test(
      `Desktop: ${how} on a locked row opens the Not_Available_Dialog; ${closeHow} returns focus to the row`,
      async () => {
        const runnerCalls = [];
        await withDesktop({ progress: progressAt(1, true), runner: makeSpyRunner(runnerCalls) }, (f) => {
          const rows = openFolder(f);
          const row = rows[3]; // 04_lists.txt needs Chapter_Level 2
          assert.equal(row.getAttribute("aria-label"), LOCKED_LABEL("04_lists.txt"));
          row.dispatch("click");
          row.focus();
          activate(row);

          assert.equal(openDialogs(f), 1);
          assert.equal(inDialog(f, "unlock-dialog__title").textContent, "Not available yet");
          assert.deepEqual(unavailableParts(f), [
            ["unlock-dialog__message", "04_lists.txt is not available yet."],
            ["unlock-dialog__prerequisite", "Solve a puzzle to unlock."],
            ["unlock-dialog__close", "Close"],
          ]);
          assert.deepEqual(noteWindowIds(f), [], "no Note_Window opens");
          assert.equal(inDialog(f, "puzzle"), undefined, "no Puzzle_Dialog opens");
          assert.deepEqual(runnerCalls, [], "no puzzle starts");
          assert.notEqual(f.doc.activeElement, row, "focus is in the dialog while it is open");

          closeDialog(f);
          assert.equal(openDialogs(f), 0);
          assert.equal(f.doc.activeElement, row, "focus returns to the row that opened it");
          assert.deepEqual(openWindowIds(f), [FOLDER_ID]);
          assert.deepEqual(runnerCalls, []);
          assert.equal(f.saves.length, 0);
        })();
      }
    );
  }
}

test(
  "Desktop: without Tutorial_Done the first row opens the Not_Available_Dialog",
  withDesktop({ progress: progressAt(6, false) }, (f) => {
    const row = openFolder(f)[0];
    row.focus();
    row.dispatch("keydown", keyEvent("Enter"));
    assert.deepEqual(unavailableParts(f), [
      ["unlock-dialog__message", "01_print.txt is not available yet."],
      ["unlock-dialog__prerequisite", "Solve a puzzle to unlock."],
      ["unlock-dialog__close", "Close"],
    ]);
    assert.deepEqual(noteWindowIds(f), []);
    inDialog(f, "unlock-dialog__close").dispatch("click");
    assert.equal(f.doc.activeElement, row);
  })
);

for (const [how, activate] of ACTIVATIONS) {
  test(
    `Desktop: ${how} on an unlocked row opens its Note_Window, and again focuses it`,
    withDesktop({ progress: progressAt(1, true) }, (f) => {
      const rows = openFolder(f);
      for (const [i, fileName] of [[0, "01_print.txt"], [1, "02_variables.txt"]]) {
        rows[i].focus();
        activate(rows[i]);
        const id = `note:${fileName}`;
        assert.equal(openDialogs(f), 0, "no dialog opens");
        assert.ok(noteWindowIds(f).includes(id), `${id} is open`);
        assert.equal(f.desktop.wm.getState().windows[id].title, fileName);
        assert.equal(f.desktop.wm.getState().focusedId, id);
      }
      assert.deepEqual(noteWindowIds(f).sort(), ["note:01_print.txt", "note:02_variables.txt"]);

      // Activating an open Note again focuses its window and opens no second one.
      rows[0].focus();
      activate(rows[0]);
      assert.equal(noteWindowIds(f).length, 2);
      assert.equal(f.desktop.wm.getState().focusedId, "note:01_print.txt");
      assert.ok(openWindowIds(f).includes(FOLDER_ID), "the folder stays open");
      assert.equal(f.saves.length, 0);
    })
  );
}

// Each chapter solve unlocks the next Note (Requirement 2.1).
const SOLVES = [
  { puzzle: CHAPTER1_PUZZLE, level: 0, answer: CHAPTER1_PUZZLE.expectedOutput, row: 1, title: "Variables store values" },
  { puzzle: CHAPTER2_PUZZLE, level: 1, answer: [...CHAPTER2_SIGNATURE].reverse().join(""), row: 2, title: "Strings and slicing" },
];

for (const s of SOLVES) {
  const fileName = FILE_NAMES[s.row];
  test(
    `Desktop: solving ${s.puzzle.id} while the folder is open turns ${fileName} unlocked in place`,
    withDesktop({ progress: progressAt(s.level, true) }, async (f) => {
      const rows = openFolder(f);
      const listbox = windowOf(f, FOLDER_ID).querySelector('[role="listbox"]');
      const before = rows.map((r) => r.getAttribute("aria-label"));
      assert.equal(before[s.row], LOCKED_LABEL(fileName));

      // Focus the locked row, then open the chapter puzzle from there.
      rows[s.row].focus();
      f.desktop.openFile(s.puzzle.fileId);
      assert.ok(inDialog(f, "puzzle"), "the Puzzle_Dialog is open");
      const focusBefore = f.doc.activeElement;

      f.runner.next = { stdout: `${s.answer}\n` };
      inDialog(f, "puzzle__run").dispatch("click");
      await flushAll();

      // The Success_Flow has refreshed the file states; the dialog is still open.
      assert.equal(f.saves.length, 1);
      assert.equal(openDialogs(f), 1);
      assert.equal(f.doc.activeElement, focusBefore, "the update moves no focus");
      const now = folderRows(f);
      now.forEach((r, i) => assert.equal(r, rows[i], `row ${i} is the same element`));
      assert.equal(windowOf(f, FOLDER_ID).querySelector('[role="listbox"]'), listbox);
      assert.equal(rows[s.row].getAttribute("aria-label"), `${fileName}, ${s.title}, unlocked`);
      assert.ok(textPieces(rows[s.row]).includes("Unlocked"));
      assert.equal(rows[s.row].descendants().filter(isSvg).length, 0);
      // Every other row keeps its status.
      rows.forEach((r, i) => {
        if (i !== s.row) assert.equal(r.getAttribute("aria-label"), before[i], `row ${i} unchanged`);
      });
      assert.equal(rows[s.row + 1].getAttribute("aria-label"), LOCKED_LABEL(FILE_NAMES[s.row + 1]));

      // After the animation the dialog closes and the reward window opens;
      // the folder window stays open with the same rows and the new status.
      mock.timers.tick(1200);
      assert.equal(openDialogs(f), 0);
      assert.ok(openWindowIds(f).includes(`file:${s.puzzle.fileId}`), "the reward window opened");
      assert.ok(openWindowIds(f).includes(FOLDER_ID), "the folder window is not closed");
      folderRows(f).forEach((r, i) => assert.equal(r, rows[i]));
      assert.equal(rows[s.row].getAttribute("aria-label"), `${fileName}, ${s.title}, unlocked`);
      assert.ok(!rows.includes(f.doc.activeElement), "the second refresh moves no focus to the folder");
      assert.equal(tabbable(rows).length, 1);
    })
  );
}
