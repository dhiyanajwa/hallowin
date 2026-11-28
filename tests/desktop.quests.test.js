// Phase 3 Desktop hooks: quest callbacks and the merged save path (tasks 7.1, 7.2).
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { mountDesktop } from "../src/os/desktop.js";
import { defaultProgress } from "../src/game/progress.js";
import { applyCalmMode } from "../src/os/controls.js";
import { makeDoc } from "./fakeDom.js";

const MESSAGE = "I think someone is following me";
const HOOKS = ["onDesktopShown", "onAppOpened", "onDiaryOpenedAfterSolve", "onDialogOpen", "onDialogClose"];

// Runner whose next run() outcome is set per test. `{ deferred: true }`
// returns a pending promise; `runner.resolve(result)` settles it later.
function makeRunner() {
  return {
    status: "ready",
    onStatusChange: null,
    next: { stdout: "" },
    resolve: null,
    run() {
      const n = this.next;
      if (n.deferred) return new Promise((res) => (this.resolve = res));
      return n.reject ? Promise.reject(n.reject) : Promise.resolve(n);
    },
    restart: () => Promise.resolve(),
  };
}

// Hook options that append [name, ...args] to `log`. `throwing` makes every hook throw.
function recordHooks(log, { throwing = false } = {}) {
  const hooks = {};
  for (const name of HOOKS) {
    hooks[name] = (...args) => {
      log.push([name, ...args]);
      if (throwing) throw new Error(`${name} failed`);
    };
  }
  return hooks;
}

// Mounts a Desktop on a fake DOM. `hooks: false` passes no quest callbacks;
// `extra` options override the recorded hooks.
function fixture({ hooks = true, throwing = false, progress, loadProgress, saveProgress, extra = {} } = {}) {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  const root = doc.createElement("div");
  const runner = makeRunner();
  const log = [];
  const saves = [];
  const desktop = mountDesktop(root, {
    doc,
    progress: progress || defaultProgress(),
    runner,
    loadProgress: loadProgress || (() => defaultProgress()),
    saveProgress: saveProgress || ((p) => saves.push(p)),
    playSuccessChime: () => {},
    requestWallpaperScare: () => log.push(["requestWallpaperScare"]),
    screen: () => ({ width: 1280, height: 720 }),
    renderers: { notes: () => {} },
    ...(hooks ? recordHooks(log, { throwing }) : {}),
    ...extra,
  });
  return { doc, desktop, runner, log, saves };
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
const names = (f) => f.log.map(([name]) => name);
const count = (f, name) => names(f).filter((n) => n === name).length;
const windowIds = (f) => Object.keys(f.desktop.wm.getState().windows);
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

async function clickRun(f, outcome) {
  f.runner.next = outcome;
  byClass(f, "puzzle__run").dispatch("click");
  await flush();
}

// Opens the Chapter 1 puzzle, solves it and waits for the success close (900 ms).
async function solve(f) {
  f.desktop.openFile("mira_diary.txt");
  await clickRun(f, { stdout: `${MESSAGE}\n` });
  mock.timers.tick(1200);
}

const pressEscape = (f) => f.desktop.dialogLayer.find(cls("unlock-dialog")).dispatch("keydown", { key: "Escape" });

// ---- onAppOpened ---------------------------------------------------------

test(
  "onAppOpened('explorer') fires only when a new window opens",
  withDesktop({}, (f) => {
    f.desktop.openApp("explorer");
    assert.deepEqual(f.log, [["onAppOpened", "explorer"]]);
    f.desktop.openApp("explorer"); // re-focus of the open window
    assert.equal(count(f, "onAppOpened"), 1);
    f.desktop.wm.close("app:explorer");
    f.desktop.openApp("explorer"); // a new window again
    assert.deepEqual(f.log, [["onAppOpened", "explorer"], ["onAppOpened", "explorer"]]);
  })
);

test(
  "onAppOpened reports the app id and ignores unknown apps and file windows",
  withDesktop({}, (f) => {
    f.desktop.openApp("notes");
    f.desktop.openApp("recycle");
    f.desktop.openApp("nope");
    f.desktop.openFile("note.txt");
    assert.deepEqual(f.log, [["onAppOpened", "notes"], ["onAppOpened", "recycle"]]);
  })
);

// ---- onDialogOpen / onDialogClose ---------------------------------------

test(
  "onDialogOpen fires once for the Puzzle_Dialog",
  withDesktop({}, (f) => {
    f.desktop.openFile("mira_diary.txt");
    assert.equal(dialogCount(f), 1);
    assert.deepEqual(names(f), ["onDialogOpen"]);
    // A second openFile while the dialog is open does not open another one.
    f.desktop.openFile("messages.db");
    assert.equal(dialogCount(f), 1);
    assert.deepEqual(names(f), ["onDialogOpen"]);
  })
);

test("onDialogOpen runs with the dialog already attached, for both dialog kinds", async () => {
  const seen = [];
  const box = {};
  const onDialogOpen = () => seen.push(dialogCount(box.f));
  await withDesktop({ extra: { onDialogOpen } }, (f) => {
    box.f = f;
    f.desktop.openFile("mira_diary.txt");
    byClass(f, "puzzle__cancel").dispatch("click");
    f.desktop.openFile("messages.db");
    assert.deepEqual(seen, [1, 1]);
  })();
});

test(
  "puzzle Cancel fires onDialogClose exactly once",
  withDesktop({}, (f) => {
    f.desktop.openFile("mira_diary.txt");
    byClass(f, "puzzle__cancel").dispatch("click");
    assert.equal(dialogCount(f), 0);
    assert.deepEqual(names(f), ["onDialogOpen", "onDialogClose"]);
  })
);

test(
  "puzzle Escape fires onDialogClose exactly once",
  withDesktop({}, (f) => {
    f.desktop.openFile("mira_diary.txt");
    pressEscape(f);
    assert.equal(dialogCount(f), 0);
    assert.deepEqual(names(f), ["onDialogOpen", "onDialogClose"]);
  })
);

test(
  "puzzle success fires onDialogClose exactly once, at the success close",
  withDesktop({}, async (f) => {
    f.desktop.openFile("mira_diary.txt");
    await clickRun(f, { stdout: MESSAGE });
    assert.deepEqual(names(f), ["onDialogOpen"], "no close before the animation ends");
    mock.timers.tick(900);
    assert.equal(dialogCount(f), 0);
    assert.equal(count(f, "onDialogClose"), 1);
    mock.timers.tick(10000);
    assert.equal(count(f, "onDialogClose"), 1);
  })
);

test(
  "'Not available yet' Close fires onDialogOpen and onDialogClose once each",
  withDesktop({}, (f) => {
    f.desktop.openFile("messages.db");
    assert.equal(byClass(f, "unlock-dialog__title").textContent, "Not available yet");
    assert.deepEqual(names(f), ["onDialogOpen"]);
    byClass(f, "unlock-dialog__close").dispatch("click");
    assert.equal(dialogCount(f), 0);
    assert.deepEqual(names(f), ["onDialogOpen", "onDialogClose"]);
  })
);

test(
  "'Not available yet' Escape fires onDialogClose exactly once",
  withDesktop({}, (f) => {
    f.desktop.openFile("messages.db");
    pressEscape(f);
    assert.equal(dialogCount(f), 0);
    assert.deepEqual(names(f), ["onDialogOpen", "onDialogClose"]);
  })
);

test(
  "destroy() with an open dialog does not fire onDialogClose",
  withDesktop({}, (f) => {
    f.desktop.openFile("mira_diary.txt");
    f.desktop.destroy();
    assert.deepEqual(names(f), ["onDialogOpen"]);
  })
);

// ---- onDiaryOpenedAfterSolve ----------------------------------------------

test(
  "onDiaryOpenedAfterSolve fires once after the solve, before the wallpaper scare request",
  withDesktop({}, async (f) => {
    f.desktop.openFile("mira_diary.txt");
    await clickRun(f, { stdout: MESSAGE });
    mock.timers.tick(899);
    assert.equal(count(f, "onDiaryOpenedAfterSolve"), 0);
    mock.timers.tick(1);
    assert.ok(windowIds(f).includes("file:mira_diary.txt"));
    assert.deepEqual(names(f), ["onDialogOpen", "onDialogClose", "onDiaryOpenedAfterSolve", "requestWallpaperScare"]);
  })
);

test(
  "a later openFile('mira_diary.txt') does not fire onDiaryOpenedAfterSolve again",
  withDesktop({}, async (f) => {
    await solve(f);
    f.desktop.wm.close("file:mira_diary.txt");
    const route = f.desktop.openFile("mira_diary.txt");
    assert.equal(route.kind, "notes");
    mock.timers.tick(10000);
    assert.equal(count(f, "onDiaryOpenedAfterSolve"), 1);
  })
);

test(
  "no hooks fire from the success flow when destroyed during the delay",
  withDesktop({}, async (f) => {
    f.desktop.openFile("mira_diary.txt");
    await clickRun(f, { stdout: MESSAGE });
    mock.timers.tick(400);
    f.desktop.destroy();
    mock.timers.tick(5000);
    assert.deepEqual(names(f), ["onDialogOpen"]);
  })
);

// ---- markShown -------------------------------------------------------------

test(
  "markShown calls onDesktopShown once per Desktop",
  withDesktop({}, (f) => {
    f.desktop.markShown();
    f.desktop.markShown();
    assert.deepEqual(f.log, [["onDesktopShown"]]);
  })
);

test(
  "markShown does nothing after destroy",
  withDesktop({}, (f) => {
    f.desktop.destroy();
    f.desktop.markShown();
    assert.deepEqual(f.log, []);
  })
);

test(
  "no hook fires after destroy",
  withDesktop({}, (f) => {
    f.desktop.destroy();
    f.desktop.openApp("explorer");
    f.desktop.openFile("messages.db");
    assert.deepEqual(f.log, []);
  })
);

// ---- Throwing callbacks ------------------------------------------------------

test(
  "throwing callbacks do not break the Desktop or the solve",
  withDesktop({ throwing: true }, async (f) => {
    f.desktop.markShown();
    f.desktop.openApp("explorer");
    assert.ok(windowIds(f).includes("app:explorer"));
    f.desktop.openFile("messages.db");
    assert.equal(dialogCount(f), 1);
    byClass(f, "unlock-dialog__close").dispatch("click");
    assert.equal(dialogCount(f), 0);
    await solve(f);
    assert.equal(dialogCount(f), 0);
    assert.ok(windowIds(f).includes("file:mira_diary.txt"));
    assert.equal(f.saves.length, 1);
    assert.deepEqual(names(f), [
      "onDesktopShown",
      "onAppOpened",
      "onDialogOpen",
      "onDialogClose",
      "onDialogOpen",
      "onDialogClose",
      "onDiaryOpenedAfterSolve",
      "requestWallpaperScare",
    ]);
  })
);

// ---- Saves -------------------------------------------------------------------

test(
  "without callbacks the Desktop works and saves exactly once per solve",
  withDesktop({ hooks: false }, async (f) => {
    f.desktop.markShown();
    f.desktop.openApp("explorer");
    await solve(f);
    assert.equal(f.saves.length, 1);
    assert.equal(f.saves[0].chapter1Complete, true);
    assert.equal(dialogCount(f), 0);
    assert.ok(windowIds(f).includes("file:mira_diary.txt"));
    mock.timers.tick(10000);
    assert.equal(f.saves.length, 1);
  })
);

// Stored v3 progress written by other modules after this Desktop loaded its session copy.
const STORED = Object.freeze({
  ...defaultProgress(),
  bootSeen: true,
  stickyDismissed: true,
  hintLevel: 2,
  tutorialComplete: true,
  shownQuestIds: ["find-diary", "learn-print"],
  calmMode: true,
});

const storedFixture = () => ({
  progress: { ...defaultProgress(), calmMode: false }, // stale session copy
  loadProgress: () => ({ ...STORED, shownQuestIds: [...STORED.shownQuestIds] }),
});

test(
  "a Chapter 1 save merges onto stored progress and keeps tutorialComplete and calmMode",
  withDesktop(storedFixture(), async (f) => {
    await solve(f);
    assert.equal(f.saves.length, 1);
    assert.deepEqual(f.saves[0], { ...STORED, shownQuestIds: ["find-diary", "learn-print"], chapter1Complete: true });
    assert.equal(f.saves[0].tutorialComplete, true);
    assert.equal(f.saves[0].calmMode, true);
  })
);

test(
  "a hint save also merges onto stored progress",
  withDesktop(storedFixture(), (f) => {
    f.desktop.openFile("mira_diary.txt");
    byClass(f, "puzzle__hint-button").dispatch("click");
    assert.equal(f.saves.length, 1);
    assert.equal(f.saves[0].chapter1HintLevel, 1);
    assert.equal(f.saves[0].tutorialComplete, true);
    assert.equal(f.saves[0].calmMode, true);
    assert.equal(f.saves[0].chapter1Complete, false);
  })
);

test(
  "getProgress returns the session copy with chapter1Complete true after a solve",
  withDesktop(storedFixture(), async (f) => {
    assert.equal(f.desktop.getProgress().chapter1Complete, false);
    await solve(f);
    const session = f.desktop.getProgress();
    assert.equal(session.chapter1Complete, true);
    assert.equal(session.calmMode, false, "the session copy keeps its own calmMode");
    assert.notEqual(session, f.saves[0]);
  })
);

test(
  "a throwing loadProgress does not break the solve; the session stays unlocked",
  withDesktop(
    {
      loadProgress: () => {
        throw new Error("storage blocked");
      },
    },
    async (f) => {
      await solve(f);
      assert.equal(dialogCount(f), 0);
      assert.ok(windowIds(f).includes("file:mira_diary.txt"));
      assert.equal(f.saves.length, 1);
      assert.equal(f.saves[0].chapter1Complete, true);
      assert.equal(f.desktop.getProgress().chapter1Complete, true);
      f.desktop.wm.close("file:mira_diary.txt");
      assert.equal(f.desktop.openFile("mira_diary.txt").kind, "notes");
      assert.equal(dialogCount(f), 0);
    }
  )
);

test(
  "no save after destroy()",
  withDesktop({}, (f) => {
    f.desktop.openFile("mira_diary.txt");
    f.desktop.destroy();
    byClass(f, "puzzle__hint-button").dispatch("click");
    assert.equal(f.saves.length, 0);
  })
);

test(
  "a solve that resolves after destroy() saves nothing and fires no hooks",
  withDesktop({}, async (f) => {
    f.desktop.openFile("mira_diary.txt");
    await clickRun(f, { deferred: true });
    assert.equal(typeof f.runner.resolve, "function");
    f.desktop.destroy();
    f.runner.resolve({ stdout: `${MESSAGE}\n` });
    await flush();
    mock.timers.tick(5000);
    assert.equal(f.saves.length, 0);
    assert.equal(f.desktop.getProgress().chapter1Complete, false);
    assert.deepEqual(names(f), ["onDialogOpen"]);
  })
);
