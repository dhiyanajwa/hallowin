// Chapters 2 and 3 on the Desktop: Prerequisite_Line, puzzles, Success_Flows,
// reward windows, file state refresh, and window bounds (task 9.3).
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { mountDesktop, puzzleFor, TASKBAR_PX } from "../src/os/desktop.js";
import { defaultProgress } from "../src/game/progress.js";
import { CHAPTER2_PUZZLE, CHAPTER2_SIGNATURE, MESSAGE_LINES } from "../src/chapters/chapter2.js";
import { CHAPTER3_PUZZLE, CHAPTER3_CONTACT_NAMES, CONTACT_CARDS } from "../src/chapters/chapter3.js";
import { renderNotes } from "../src/apps/notes.js";
import { contactCardLabel } from "../src/apps/contacts.js";
import { applyCalmMode } from "../src/os/controls.js";
import { makeDoc } from "./fakeDom.js";

// Progress at chapter level 0 to 3.
function progressAt(level, extra = {}) {
  return {
    ...defaultProgress(),
    chapter1Complete: level >= 1,
    chapter2Complete: level >= 2,
    chapter3Complete: level >= 3,
    ...extra,
  };
}

// Runner whose next run() outcome is set per test. `{ deferred: true }`
// returns a pending promise that `runner.resolve(result)` settles later.
function makeRunner() {
  return {
    status: "ready",
    onStatusChange: null,
    calls: [],
    next: { stdout: "" },
    resolve: null,
    run(code) {
      this.calls.push(code);
      const n = this.next;
      if (n.deferred) return new Promise((res) => (this.resolve = res));
      return n.reject ? Promise.reject(n.reject) : Promise.resolve(n);
    },
    restart: () => Promise.resolve(),
  };
}

// Runner that records any property access, for "never touched" checks.
function makeSpyRunner(calls) {
  return new Proxy({}, { get: (_, name) => { calls.push(String(name)); return () => {}; } });
}

const HOOKS = [
  "onDialogOpen",
  "onDialogClose",
  "onFileOpenedAfterSolve",
  "onDiaryOpenedAfterSolve",
  "requestCorvinMessage",
  "requestWallpaperScare",
];

// Mounts a Desktop on a fake DOM with a fake store. Each hook logs its name,
// its arguments, and the window ids open at the moment it was called.
function fixture({ progress = progressAt(0), screen = { width: 1280, height: 720 }, runner } = {}) {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  const root = doc.createElement("div");
  const box = { desktop: null };
  const log = [];
  const hooks = {};
  for (const name of HOOKS) {
    hooks[name] = (...args) => {
      const windows = box.desktop ? Object.keys(box.desktop.wm.getState().windows) : [];
      log.push({ name, args, windows });
    };
  }
  let stored = structuredClone(progress);
  const saves = [];
  const notesCalls = [];
  const theRunner = runner || makeRunner();
  const desktop = mountDesktop(root, {
    doc,
    progress: structuredClone(progress),
    runner: theRunner,
    loadProgress: () => structuredClone(stored),
    saveProgress: (p) => {
      saves.push(p);
      stored = structuredClone(p);
    },
    playSuccessChime: () => {},
    screen: () => screen,
    renderers: {
      notes: (el, ctx) => {
        notesCalls.push(ctx);
        return renderNotes(el, ctx);
      },
    },
    ...hooks,
  });
  box.desktop = desktop;
  return { doc, desktop, runner: theRunner, log, saves, notesCalls };
}

// Runs `fn` with mocked setTimeout and always tears the Desktop down.
const withDesktop = (opts, fn) => async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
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
const names = (f) => f.log.map((e) => e.name);
const windowEl = (f, id) => f.desktop.element.querySelector(`div.window[data-window-id="${id}"]`);
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

async function clickRun(f, outcome) {
  f.runner.next = outcome;
  byClass(f, "puzzle__run").dispatch("click");
  await flush();
}

const padlockClass = (f) => {
  const p = f.desktop.dialogLayer.find((e) => (e.attributes.class || "").includes("puzzle__padlock "));
  return p ? p.attributes.class : null;
};

// Status shown for a file in the File_Explorer and in the Start_Menu.
function explorerStatus(f, fileId) {
  const row = f.desktop.element.querySelector(`div.explorer__item[data-file-id="${fileId}"]`);
  const m = /explorer__item--(\w+)/.exec(row.className);
  return m ? m[1] : null;
}
function startMenuStatus(f, fileId) {
  return f.desktop.element.querySelector(`button.start-menu__file[data-file-id="${fileId}"]`).dataset.status;
}

// ---- Not_Available_Dialog with a Prerequisite_Line --------------------------

// [className, text] for each element of the dialog content, in order.
function dialogParts(f) {
  const body = byClass(f, "unlock-dialog__body");
  return body.children[0].children.map((e) => [e.className, e.textContent]);
}

const UNAVAILABLE_CASES = [
  { fileId: "messages.db", level: 0, line: "Solve mira_diary.txt first." },
  { fileId: "contacts.zip", level: 0, line: "Solve messages.db first." },
  { fileId: "contacts.zip", level: 1, line: "Solve messages.db first." },
];

for (const { fileId, level, line } of UNAVAILABLE_CASES) {
  test(`${fileId} at level ${level} shows the Not_Available_Dialog with "${line}"`, async () => {
    const runnerCalls = [];
    await withDesktop({ progress: progressAt(level), runner: makeSpyRunner(runnerCalls) }, (f) => {
      const route = f.desktop.openFile(fileId);
      assert.deepEqual(route, { kind: "unavailable", fileId });
      assert.equal(dialogCount(f), 1);
      assert.equal(byClass(f, "unlock-dialog__title").textContent, "Not available yet");
      assert.deepEqual(dialogParts(f), [
        ["unlock-dialog__message", `${fileId} is not available yet.`],
        ["unlock-dialog__prerequisite", line],
        ["unlock-dialog__close", "Close"],
      ]);
      assert.deepEqual(runnerCalls, []);
      assert.deepEqual(windowIds(f), []);
      byClass(f, "unlock-dialog__close").dispatch("click");
      assert.equal(dialogCount(f), 0);
      assert.deepEqual(names(f), ["onDialogOpen", "onDialogClose"]);
      assert.deepEqual(runnerCalls, []);
      assert.deepEqual(windowIds(f), []);
    })();
  });
}

for (const fileId of ["nope.bin", "__proto__", "constructor"]) {
  test(`an unknown id (${fileId}) keeps the Phase 2 dialog with no prerequisite element`, async () => {
    const runnerCalls = [];
    await withDesktop({ progress: progressAt(0), runner: makeSpyRunner(runnerCalls) }, (f) => {
      assert.equal(f.desktop.openFile(fileId).kind, "unavailable");
      assert.deepEqual(dialogParts(f), [
        ["unlock-dialog__message", `${fileId} is not available yet.`],
        ["unlock-dialog__close", "Close"],
      ]);
      assert.equal(byClass(f, "unlock-dialog__prerequisite"), undefined);
      assert.deepEqual(runnerCalls, []);
      assert.deepEqual(windowIds(f), []);
    })();
  });
}

// ---- Chapter 2 and Chapter 3 puzzles and Success_Flows ----------------------

// Checks the Messages_Window content.
function checkMessagesWindow(f) {
  assert.equal(f.desktop.wm.getState().windows["file:messages.db"].title, "messages.db");
  const ctx = f.notesCalls.at(-1);
  assert.deepEqual(ctx.lines, MESSAGE_LINES);
  assert.equal(ctx.handwriting, false);
  const article = windowEl(f, "file:messages.db").find((e) => e.tagName === "ARTICLE");
  assert.equal(article.className, "notes-article", "no handwriting class");
  assert.equal(article.getAttribute("tabindex"), "0");
  assert.equal(article.getAttribute("aria-label"), "messages.db");
  assert.deepEqual(article.children.map((p) => p.textContent), [...MESSAGE_LINES]);
}

// Checks the Contacts_Window content.
function checkContactsWindow(f) {
  assert.equal(f.desktop.wm.getState().windows["file:contacts.zip"].title, "contacts.zip");
  const win = windowEl(f, "file:contacts.zip");
  const section = win.find(cls("contacts"));
  assert.equal(section.getAttribute("tabindex"), "0");
  const list = win.find((e) => e.tagName === "UL");
  assert.equal(list.getAttribute("role"), "list");
  const cards = list.children;
  assert.equal(cards.length, CONTACT_CARDS.length);
  cards.forEach((li, i) => {
    assert.equal(li.getAttribute("aria-label"), contactCardLabel(CONTACT_CARDS[i]));
    assert.deepEqual(li.children.map((p) => p.textContent), [CONTACT_CARDS[i].name, CONTACT_CARDS[i].detail]);
  });
}

const CHAPTERS = [
  {
    name: "Chapter 2",
    puzzle: CHAPTER2_PUZZLE,
    fileId: "messages.db",
    level: 1,
    completeKey: "chapter2Complete",
    hintKey: "chapter2HintLevel",
    answer: [...CHAPTER2_SIGNATURE].reverse().join(""),
    scare: "requestCorvinMessage",
    after: { "messages.db": "unlocked", "contacts.zip": "locked" },
    checkReward: checkMessagesWindow,
  },
  {
    name: "Chapter 3",
    puzzle: CHAPTER3_PUZZLE,
    fileId: "contacts.zip",
    level: 2,
    completeKey: "chapter3Complete",
    hintKey: "chapter3HintLevel",
    answer: CHAPTER3_CONTACT_NAMES[2],
    scare: null,
    after: { "messages.db": "unlocked", "contacts.zip": "unlocked" },
    checkReward: checkContactsWindow,
  },
];

for (const c of CHAPTERS) {
  const windowId = `file:${c.fileId}`;
  const opts = (extra = {}) => ({ progress: progressAt(c.level, extra) });

  test(
    `${c.name}: the puzzle opens with the lesson before the prompt and the Code_Box`,
    withDesktop(opts(), (f) => {
      const route = f.desktop.openFile(c.fileId);
      assert.deepEqual(route, { kind: "puzzle", puzzleId: c.puzzle.id, fileId: c.fileId });
      assert.equal(dialogCount(f), 1);
      const content = f.desktop.dialogLayer.find(cls("puzzle"));
      const at = (name) => content.children.findIndex(cls(name));
      assert.ok(at("puzzle__lesson") >= 0);
      assert.ok(at("puzzle__lesson") < at("puzzle__prompt"));
      assert.ok(at("puzzle__prompt") < at("puzzle__code-box"));
      const lesson = content.children[at("puzzle__lesson")];
      assert.deepEqual(lesson.children.map((p) => p.textContent), c.puzzle.lesson);
      assert.equal(content.children[at("puzzle__prompt")].textContent, c.puzzle.prompt);
      assert.equal(content.children[at("puzzle__code-box")].value, c.puzzle.starterCode);
      assert.deepEqual(names(f), ["onDialogOpen"]);
      assert.deepEqual(windowIds(f), []);
    })
  );

  test(
    `${c.name}: a wrong run shows the wrong text and saves nothing`,
    withDesktop(opts(), async (f) => {
      f.desktop.openFile(c.fileId);
      await clickRun(f, { stdout: `${c.answer} \n` });
      assert.equal(byClass(f, "puzzle__feedback").textContent, c.puzzle.wrongText);
      assert.equal(f.saves.length, 0);
      mock.timers.tick(5000);
      assert.equal(dialogCount(f), 1);
      assert.deepEqual(windowIds(f), []);
      assert.deepEqual(names(f), ["onDialogOpen"]);
    })
  );

  test(
    `${c.name}: Hint saves ${c.hintKey}: 1 and a reopened dialog shows the hint`,
    withDesktop(opts(), (f) => {
      f.desktop.openFile(c.fileId);
      byClass(f, "puzzle__hint-button").dispatch("click");
      assert.equal(f.saves.length, 1);
      assert.equal(f.saves[0][c.hintKey], 1);
      assert.equal(f.saves[0][c.completeKey], false);
      byClass(f, "puzzle__cancel").dispatch("click");
      assert.equal(dialogCount(f), 0);
      f.desktop.openFile(c.fileId);
      const hints = byClass(f, "puzzle__hints").children.map((p) => p.textContent);
      assert.deepEqual(hints, [c.puzzle.hints[0]]);
    })
  );

  test(
    `${c.name}: a correct run saves once, breaks the lock, and opens the reward window`,
    withDesktop(opts(), async (f) => {
      f.desktop.openApp("explorer");
      assert.equal(explorerStatus(f, c.fileId), "locked");
      assert.equal(startMenuStatus(f, c.fileId), "locked");
      f.desktop.openFile(c.fileId);
      await clickRun(f, { stdout: `${c.answer}\n` });

      // Session copy first, then exactly one save.
      assert.equal(f.saves.length, 1);
      assert.equal(f.saves[0][c.completeKey], true);
      assert.equal(f.desktop.getProgress()[c.completeKey], true);
      assert.equal(byClass(f, "puzzle__feedback").textContent, c.puzzle.successText);
      const pad = padlockClass(f);
      assert.match(pad, /is-breaking/);
      assert.doesNotMatch(pad, /is-unlocked/);
      assert.equal(dialogCount(f), 1, "dialog stays open during the animation");
      assert.ok(!windowIds(f).includes(windowId));

      mock.timers.tick(1200);
      assert.equal(dialogCount(f), 0);
      assert.ok(windowIds(f).includes(windowId));
      c.checkReward(f);

      // Hooks: dialog open/close once each, then the file report and the scare.
      const expected = ["onDialogOpen", "onDialogClose", "onFileOpenedAfterSolve"];
      if (c.scare) expected.push(c.scare);
      assert.deepEqual(names(f), expected);
      const report = f.log.find((e) => e.name === "onFileOpenedAfterSolve");
      assert.deepEqual(report.args, [c.fileId]);
      assert.ok(report.windows.includes(windowId), "reported after the window opened");
      if (c.scare) {
        const scare = f.log.find((e) => e.name === c.scare);
        assert.ok(scare.windows.includes(windowId), "scare requested after the window opened");
      }
      assert.ok(!names(f).includes("requestWallpaperScare"));
      assert.ok(!names(f).includes("onDiaryOpenedAfterSolve"));

      // File state refresh in the File_Explorer and the Start_Menu.
      for (const [fileId, status] of Object.entries(c.after)) {
        assert.equal(explorerStatus(f, fileId), status, `explorer ${fileId}`);
        assert.equal(startMenuStatus(f, fileId), status, `start menu ${fileId}`);
      }

      mock.timers.tick(10000);
      assert.equal(f.saves.length, 1);
      assert.deepEqual(names(f), expected);
    })
  );

  test(
    `${c.name}: Calm_Mode shows the static is-unlocked padlock`,
    withDesktop(opts({ calmMode: true }), async (f) => {
      f.desktop.openFile(c.fileId);
      await clickRun(f, { stdout: c.answer });
      const pad = padlockClass(f);
      assert.match(pad, /is-unlocked/);
      assert.doesNotMatch(pad, /is-breaking/);
      mock.timers.tick(1200);
      assert.equal(dialogCount(f), 0);
      assert.ok(windowIds(f).includes(windowId));
      assert.equal(f.saves.length, 1);
    })
  );

  test(
    `${c.name}: a later openFile focuses or reopens the window and reports nothing`,
    withDesktop(opts(), async (f) => {
      f.desktop.openFile(c.fileId);
      await clickRun(f, { stdout: c.answer });
      mock.timers.tick(1200);
      const logged = f.log.length;

      f.desktop.openApp("explorer");
      assert.equal(f.desktop.wm.getState().focusedId, "app:explorer");
      const route = f.desktop.openFile(c.fileId);
      assert.equal(route.kind, c.puzzle.id === "chapter2" ? "notes" : "contacts");
      assert.equal(f.desktop.wm.getState().focusedId, windowId);
      assert.deepEqual(windowIds(f).sort(), ["app:explorer", windowId].sort());

      f.desktop.wm.close(windowId);
      f.desktop.openFile(c.fileId);
      assert.ok(windowIds(f).includes(windowId));
      c.checkReward(f);
      assert.equal(dialogCount(f), 0);
      mock.timers.tick(10000);
      assert.equal(f.log.length, logged, "no hook or scare request");
      assert.equal(f.saves.length, 1);
    })
  );

  test(
    `${c.name}: a correct run resolved after destroy() saves nothing and calls no hook`,
    withDesktop(opts(), async (f) => {
      f.desktop.openFile(c.fileId);
      await clickRun(f, { deferred: true });
      assert.equal(typeof f.runner.resolve, "function");
      f.desktop.destroy();
      f.runner.resolve({ stdout: `${c.answer}\n` });
      await flush();
      mock.timers.tick(5000);
      assert.equal(f.saves.length, 0);
      assert.equal(f.desktop.getProgress()[c.completeKey], false);
      assert.deepEqual(names(f), ["onDialogOpen"]);
    })
  );
}

// ---- puzzleFor ------------------------------------------------------------------

test("puzzleFor returns the three definitions and null for anything else", () => {
  assert.equal(puzzleFor("chapter2"), CHAPTER2_PUZZLE);
  assert.equal(puzzleFor("chapter3"), CHAPTER3_PUZZLE);
  assert.equal(puzzleFor("chapter1").id, "chapter1");
  assert.equal(puzzleFor("chapter7"), null);
  assert.equal(puzzleFor("constructor"), null);
  assert.equal(puzzleFor(undefined), null);
});

// ---- Window bounds ----------------------------------------------------------------

for (const screen of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
  test(
    `both reward windows fit above the Taskbar at ${screen.width}x${screen.height}`,
    withDesktop({ progress: progressAt(3), screen }, (f) => {
      f.desktop.openFile("messages.db");
      f.desktop.openFile("contacts.zip");
      const windows = f.desktop.wm.getState().windows;
      for (const id of ["file:messages.db", "file:contacts.zip"]) {
        const w = windows[id];
        assert.ok(w, `${id} is open`);
        assert.ok(w.x >= 0 && w.y >= 0, `${id} starts inside the screen`);
        assert.ok(w.x + w.w <= screen.width, `${id} fits the width`);
        assert.ok(w.y + w.h <= screen.height - TASKBAR_PX, `${id} stays above the Taskbar`);
      }
    })
  );
}
