// Chapters 4 to 6 on the Desktop: Prerequisite_Lines, puzzles, Success_Flows,
// reward windows, Corvin_Second_Toast request, Countdown, file listing, and
// window bounds (task 12.4).
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { mountDesktop, puzzleFor, TASKBAR_PX } from "../src/os/desktop.js";
import { defaultProgress } from "../src/game/progress.js";
import { CHAPTER1_PUZZLE } from "../src/chapters/chapter1.js";
import { CHAPTER2_PUZZLE } from "../src/chapters/chapter2.js";
import { CHAPTER3_PUZZLE } from "../src/chapters/chapter3.js";
import { CHAPTER4_PUZZLE, CHAPTER4_FRAGMENTS, DESIGN_FILE_LINES } from "../src/chapters/chapter4.js";
import { CHAPTER5_PUZZLE, DOOR_LOG_LINES } from "../src/chapters/chapter5.js";
import { CHAPTER6_PUZZLE, CHAPTER6_SOURCE, buildTraceLines } from "../src/chapters/chapter6.js";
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

// Fixed local clock for the Trace_Window and the Countdown.
const FIXED_NOW = new Date(2026, 0, 15, 0, 7);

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
  "requestCorvinSecond",
  "onCountdownEnded",
];

const SCARES = ["requestWallpaperScare", "requestCorvinMessage", "requestCorvinSecond"];

// The Countdown_Display, only while it sits in the System_Tray.
const countdownEl = (desktop) => desktop.element.querySelector("span.taskbar__countdown");

// Mounts a Desktop on a fake DOM with a fake store. Each hook logs its name,
// its arguments, the open window ids, and whether the Countdown is shown.
function fixture({ progress = progressAt(0), screen = { width: 1280, height: 720 }, runner, now = () => FIXED_NOW } = {}) {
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
      const d = box.desktop;
      const windows = d ? Object.keys(d.wm.getState().windows) : [];
      log.push({ name, args, windows, countdown: d ? !!countdownEl(d) : false });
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
    now,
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

// Status shown for a file in the File_Explorer.
function explorerStatus(f, fileId) {
  const row = f.desktop.element.querySelector(`div.explorer__item[data-file-id="${fileId}"]`);
  const m = /explorer__item--(\w+)/.exec(row.className);
  return m ? m[1] : null;
}

// Expected File_Status of every Story_File at a Chapter_Level (R1.5).
const STORY = [
  ["mira_diary.txt", 1, true], ["messages.db", 2, true], ["contacts.zip", 3, true],
  ["note.txt", null, false], ["Private/", 4, true], ["door_log.csv", 5, true],
  ["trace.exe", 6, true], ["send_evidence.exe", 6, false],
];
function statusesAt(level) {
  const out = {};
  for (const [id, chapter, hasPuzzle] of STORY) {
    if (chapter === null || level >= chapter) out[id] = "unlocked";
    else if (hasPuzzle && level === chapter - 1) out[id] = "locked";
    else out[id] = "unavailable";
  }
  return out;
}

// ---- Not_Available_Dialog with a Prerequisite_Line --------------------------

// [className, text] for each element of the dialog content, in order.
function dialogParts(f) {
  const body = byClass(f, "unlock-dialog__body");
  return body.children[0].children.map((e) => [e.className, e.textContent]);
}

const LATE_UNAVAILABLE = [
  { fileId: "Private/", below: 3, line: "Solve contacts.zip first." },
  { fileId: "door_log.csv", below: 4, line: "Solve Private/ first." },
  { fileId: "trace.exe", below: 5, line: "Solve door_log.csv first." },
  { fileId: "send_evidence.exe", below: 6, line: "Solve trace.exe first." },
];

for (const { fileId, below, line } of LATE_UNAVAILABLE) {
  for (let level = 0; level < below; level++) {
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
}

// ---- Chapter 4, 5, and 6 puzzles and Success_Flows --------------------------

// Checks a reward Notes window: title, lines, no handwriting, focusable.
function checkRewardWindow(f, fileId, lines) {
  const id = `file:${fileId}`;
  assert.equal(f.desktop.wm.getState().windows[id].title, fileId);
  const ctx = f.notesCalls.at(-1);
  assert.deepEqual(ctx.lines, lines);
  assert.equal(ctx.handwriting, false);
  assert.equal(ctx.focusable, true);
  const article = windowEl(f, id).find((e) => e.tagName === "ARTICLE");
  assert.equal(article.className, "notes-article", "no handwriting class");
  assert.equal(article.getAttribute("tabindex"), "0");
  assert.equal(article.getAttribute("aria-label"), fileId);
  assert.deepEqual(article.children.map((p) => p.textContent), [...lines]);
}

const CHAPTERS = [
  {
    name: "Chapter 4",
    puzzle: CHAPTER4_PUZZLE,
    fileId: "Private/",
    level: 3,
    completeKey: "chapter4Complete",
    hintKey: "chapter4HintLevel",
    answer: CHAPTER4_FRAGMENTS.join(""),
    lines: () => DESIGN_FILE_LINES,
  },
  {
    name: "Chapter 5",
    puzzle: CHAPTER5_PUZZLE,
    fileId: "door_log.csv",
    level: 4,
    completeKey: "chapter5Complete",
    hintKey: "chapter5HintLevel",
    answer: "ALERT",
    scare: "requestCorvinSecond",
    lines: () => DOOR_LOG_LINES,
  },
  {
    name: "Chapter 6",
    puzzle: CHAPTER6_PUZZLE,
    fileId: "trace.exe",
    level: 5,
    completeKey: "chapter6Complete",
    hintKey: "chapter6HintLevel",
    answer: "login from " + CHAPTER6_SOURCE,
    lines: () => buildTraceLines(FIXED_NOW),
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
      f.desktop.openFile(c.fileId);
      await clickRun(f, { stdout: `${c.answer}\n` });

      // Session copy first, then exactly one save with the chapter flag.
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
      checkRewardWindow(f, c.fileId, c.lines());

      // Hooks: dialog open/close once each, then the file report, then the scare.
      const expected = ["onDialogOpen", "onDialogClose", "onFileOpenedAfterSolve"];
      if (c.scare) expected.push(c.scare);
      assert.deepEqual(names(f), expected);
      const report = f.log.find((e) => e.name === "onFileOpenedAfterSolve");
      assert.deepEqual(report.args, [c.fileId]);
      assert.ok(report.windows.includes(windowId), "reported after the window opened");
      for (const scare of SCARES) {
        if (scare !== c.scare) assert.ok(!names(f).includes(scare), `no ${scare}`);
      }

      // File_Explorer statuses for the new Progress (R1.15, R11.14).
      const after = statusesAt(c.level + 1);
      for (const [fileId, status] of Object.entries(after)) {
        assert.equal(explorerStatus(f, fileId), status, `explorer ${fileId}`);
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
      assert.deepEqual(route, { kind: "notes", fileId: c.fileId });
      assert.equal(f.desktop.wm.getState().focusedId, windowId);
      assert.deepEqual(windowIds(f).sort(), ["app:explorer", windowId].sort());

      f.desktop.wm.close(windowId);
      f.desktop.openFile(c.fileId);
      assert.ok(windowIds(f).includes(windowId));
      checkRewardWindow(f, c.fileId, c.lines());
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

// ---- Corvin_Second_Toast request and Countdown --------------------------------

test(
  "Chapter 5: requests the Corvin_Second_Toast once, then shows the Countdown at 10:00",
  withDesktop({ progress: progressAt(4) }, async (f) => {
    assert.equal(countdownEl(f.desktop), null);
    f.desktop.openFile("door_log.csv");
    await clickRun(f, { stdout: "ALERT\n" });
    assert.equal(countdownEl(f.desktop), null, "no Countdown before the reward");
    mock.timers.tick(1200);
    const requests = f.log.filter((e) => e.name === "requestCorvinSecond");
    assert.equal(requests.length, 1);
    assert.deepEqual(requests[0].args, []);
    assert.ok(requests[0].windows.includes("file:door_log.csv"), "after the Door_Log_Window opened");
    assert.equal(requests[0].countdown, false, "the Countdown starts after the request");
    const el = countdownEl(f.desktop);
    assert.ok(el, "Countdown_Display shown");
    assert.equal(el.textContent, "10:00");
    assert.equal(el.getAttribute("role"), "timer");
    mock.timers.tick(10000);
    assert.equal(f.log.filter((e) => e.name === "requestCorvinSecond").length, 1);
  })
);

test(
  "Chapter 4 requests no scare and shows no Countdown",
  withDesktop({ progress: progressAt(3) }, async (f) => {
    f.desktop.markShown();
    f.desktop.openFile("Private/");
    await clickRun(f, { stdout: CHAPTER4_PUZZLE.expectedOutput });
    mock.timers.tick(10000);
    for (const scare of SCARES) assert.ok(!names(f).includes(scare), `no ${scare}`);
    assert.equal(countdownEl(f.desktop), null);
  })
);

test(
  "Chapter 6 requests no scare and removes the Countdown_Display",
  withDesktop({ progress: progressAt(5) }, async (f) => {
    f.desktop.markShown();
    assert.equal(countdownEl(f.desktop).textContent, "10:00");
    f.desktop.openFile("trace.exe");
    await clickRun(f, { stdout: CHAPTER6_PUZZLE.expectedOutput });
    assert.equal(countdownEl(f.desktop), null, "removed right after the save");
    mock.timers.tick(10000);
    assert.equal(countdownEl(f.desktop), null);
    for (const scare of SCARES) assert.ok(!names(f).includes(scare), `no ${scare}`);
    assert.ok(!names(f).includes("onCountdownEnded"));
  })
);

const EARLY = [
  { puzzle: CHAPTER1_PUZZLE, level: 0 },
  { puzzle: CHAPTER2_PUZZLE, level: 1 },
  { puzzle: CHAPTER3_PUZZLE, level: 2 },
];

for (const { puzzle, level } of EARLY) {
  test(
    `${puzzle.id} requests no Corvin_Second_Toast and no Countdown`,
    withDesktop({ progress: progressAt(level) }, async (f) => {
      f.desktop.markShown();
      f.desktop.openFile(puzzle.fileId);
      await clickRun(f, { stdout: puzzle.expectedOutput });
      assert.equal(f.saves.length, 1);
      mock.timers.tick(10000);
      assert.ok(windowIds(f).includes(`file:${puzzle.fileId}`));
      assert.ok(!names(f).includes("requestCorvinSecond"));
      assert.ok(!names(f).includes("onCountdownEnded"));
      assert.equal(countdownEl(f.desktop), null);
    })
  );
}

// ---- puzzleFor --------------------------------------------------------------

test("puzzleFor returns chapter1 to chapter6 and null for anything else", () => {
  const all = [CHAPTER1_PUZZLE, CHAPTER2_PUZZLE, CHAPTER3_PUZZLE, CHAPTER4_PUZZLE, CHAPTER5_PUZZLE, CHAPTER6_PUZZLE];
  all.forEach((def, i) => assert.equal(puzzleFor(`chapter${i + 1}`), def));
  for (const bad of ["chapter7", "__proto__", "constructor", "", undefined, null, 42]) {
    assert.equal(puzzleFor(bad), null, `puzzleFor(${String(bad)})`);
  }
});

// ---- File listing ---------------------------------------------------------------

test(
  "the File_Explorer lists nine files and the Start_Menu four",
  withDesktop({ progress: progressAt(4) }, (f) => {
    f.desktop.openApp("explorer");
    const rows = f.desktop.element.querySelectorAll("div.explorer__item");
    // The eight Story_Files with thoughts.txt directly after note.txt.
    const expectedIds = STORY.map(([id]) => id).flatMap((id) => (id === "note.txt" ? [id, "thoughts.txt"] : [id]));
    assert.deepEqual(rows.map((r) => r.dataset.fileId), expectedIds);
    for (const [fileId, status] of Object.entries(statusesAt(4))) {
      assert.equal(explorerStatus(f, fileId), status, fileId);
    }
    const startFiles = f.desktop.element.querySelectorAll("button.start-menu__file");
    assert.deepEqual(
      startFiles.map((b) => b.dataset.fileId).sort(),
      ["contacts.zip", "messages.db", "mira_diary.txt", "note.txt"]
    );
  })
);

// ---- Trace_Window clock -------------------------------------------------------

test(
  "the Trace_Window uses the injected now",
  withDesktop({ progress: progressAt(6), now: () => new Date(2025, 2, 2, 14, 5) }, (f) => {
    f.desktop.openFile("trace.exe");
    checkRewardWindow(f, "trace.exe", [
      "Remote login history",
      "2025-10-31 14:05  login from mira-laptop",
      "She is still logging in.",
    ]);
  })
);

// ---- Window bounds --------------------------------------------------------------

for (const screen of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
  test(
    `the three reward windows fit above the Taskbar at ${screen.width}x${screen.height}`,
    withDesktop({ progress: progressAt(6), screen }, (f) => {
      const ids = ["Private/", "door_log.csv", "trace.exe"];
      for (const id of ids) f.desktop.openFile(id);
      const windows = f.desktop.wm.getState().windows;
      for (const fileId of ids) {
        const id = `file:${fileId}`;
        const w = windows[id];
        assert.ok(w, `${id} is open`);
        assert.ok(w.x >= 0 && w.y >= 0, `${id} starts inside the screen`);
        assert.ok(w.x + w.w <= screen.width, `${id} fits the width`);
        assert.ok(w.y + w.h <= screen.height - TASKBAR_PX, `${id} stays above the Taskbar`);
      }
    })
  );
}
