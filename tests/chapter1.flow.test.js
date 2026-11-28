import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { mountDesktop } from "../src/os/desktop.js";
import { defaultProgress } from "../src/game/progress.js";
import { CHAPTER1_PUZZLE, DIARY_LINES } from "../src/chapters/chapter1.js";
import { FEEDBACK, buildFeedback } from "../src/chapters/tutorial.js";
import { applyCalmMode } from "../src/os/controls.js";
import { makeDoc } from "./fakeDom.js";

const MESSAGE = "I think someone is following me";

// Runner whose next run() outcome is set per test.
function makeRunner() {
  return {
    status: "ready",
    onStatusChange: null,
    calls: [],
    next: { stdout: "" },
    run(code) {
      this.calls.push(code);
      const n = this.next;
      return n.reject ? Promise.reject(n.reject) : Promise.resolve(n);
    },
    restart: () => Promise.resolve(),
  };
}

function fixture({ calm = false, saveProgress, requestWallpaperScare } = {}) {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  const root = doc.createElement("div");
  const runner = makeRunner();
  const saves = [];
  const notesCalls = [];
  const announced = [];
  const desktop = mountDesktop(root, {
    doc,
    progress: { ...defaultProgress(), calmMode: calm },
    runner,
    announce: (t) => announced.push(t),
    saveProgress: saveProgress || ((p) => saves.push(p)),
    playSuccessChime: () => {},
    requestWallpaperScare,
    screen: () => ({ width: 1280, height: 720 }),
    renderers: { notes: (_el, ctx) => notesCalls.push(ctx) },
  });
  return { doc, desktop, runner, saves, notesCalls, announced };
}

const cls = (name) => (e) => (e.className || "").split(/\s+/).includes(name);
const dialogCount = (f) => f.desktop.dialogLayer.querySelectorAll(".unlock-dialog").length;
const feedbackText = (f) => f.desktop.dialogLayer.find(cls("puzzle__feedback")).textContent;
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

async function clickRun(f, outcome) {
  f.runner.next = outcome;
  f.desktop.dialogLayer.find(cls("puzzle__run")).dispatch("click");
  await flush();
}

function withFlow(opts, fn) {
  return async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    const f = fixture(opts);
    try {
      f.desktop.openFile("mira_diary.txt");
      await fn(f);
    } finally {
      f.desktop.destroy();
      applyCalmMode(false);
      mock.timers.reset();
    }
  };
}

const padlockClass = (f) => {
  const p = f.desktop.dialogLayer.find((e) => (e.attributes.class || "").includes("puzzle__padlock "));
  return p ? p.attributes.class : null;
};

test(
  "wrong output keeps the dialog open and shows the wrong text",
  withFlow({}, async (f) => {
    await clickRun(f, { stdout: "nope\n" });
    assert.equal(dialogCount(f), 1);
    assert.equal(feedbackText(f), CHAPTER1_PUZZLE.wrongText);
    assert.equal(f.saves.length, 0);
    mock.timers.tick(5000);
    assert.equal(dialogCount(f), 1);
  })
);

test(
  "error and timeout show the Phase 1 feedback text",
  withFlow({}, async (f) => {
    const err = { type: "error", errorType: "NameError", message: "name 'x' is not defined" };
    await clickRun(f, { reject: err });
    assert.equal(feedbackText(f), buildFeedback(err));
    assert.match(feedbackText(f), new RegExp(`^${FEEDBACK.errorPrefix}`));
    await clickRun(f, { reject: { type: "timeout" } });
    assert.equal(feedbackText(f), FEEDBACK.timeout);
    assert.equal(dialogCount(f), 1);
  })
);

test(
  "print(message) output unlocks, and a trailing newline is accepted",
  withFlow({}, async (f) => {
    await clickRun(f, { stdout: `${MESSAGE}\n` });
    assert.equal(feedbackText(f), CHAPTER1_PUZZLE.successText);
    assert.ok(f.announced.includes(CHAPTER1_PUZZLE.successText));
    mock.timers.tick(1200);
    assert.equal(dialogCount(f), 0);
    assert.deepEqual(f.runner.calls, [CHAPTER1_PUZZLE.starterCode]);
    const diary = f.notesCalls.at(-1);
    assert.deepEqual(diary.lines, DIARY_LINES);
    assert.ok("file:mira_diary.txt" in f.desktop.wm.getState().windows);
  })
);

test(
  "exact output without a newline also unlocks",
  withFlow({}, async (f) => {
    await clickRun(f, { stdout: MESSAGE });
    mock.timers.tick(1200);
    assert.equal(dialogCount(f), 0);
  })
);

test(
  "progress is saved with chapter1Complete true",
  withFlow({}, async (f) => {
    await clickRun(f, { stdout: MESSAGE });
    assert.equal(f.saves.length, 1);
    assert.equal(f.saves[0].chapter1Complete, true);
  })
);

test(
  "a failing saveProgress still unlocks for the session",
  withFlow(
    {
      saveProgress: () => {
        throw new Error("quota");
      },
    },
    async (f) => {
      await clickRun(f, { stdout: MESSAGE });
      mock.timers.tick(1200);
      assert.equal(dialogCount(f), 0);
      assert.ok("file:mira_diary.txt" in f.desktop.wm.getState().windows);
      const route = f.desktop.openFile("mira_diary.txt");
      assert.equal(route.kind, "notes");
    }
  )
);

test(
  "the second open goes to Notes with no dialog",
  withFlow({}, async (f) => {
    await clickRun(f, { stdout: MESSAGE });
    mock.timers.tick(1200);
    f.desktop.wm.close("file:mira_diary.txt");
    const route = f.desktop.openFile("mira_diary.txt");
    assert.deepEqual(route, { kind: "notes", fileId: "mira_diary.txt" });
    assert.equal(dialogCount(f), 0);
    assert.equal(f.desktop.dialogLayer.find(cls("puzzle__run")), undefined);
    assert.ok("file:mira_diary.txt" in f.desktop.wm.getState().windows);
  })
);

test(
  "normal motion uses the is-breaking animation class",
  withFlow({}, async (f) => {
    await clickRun(f, { stdout: MESSAGE });
    const c = padlockClass(f);
    assert.match(c, /is-breaking/);
    assert.doesNotMatch(c, /is-unlocked/);
  })
);

test(
  "Calm Mode skips the animation and uses is-unlocked",
  withFlow({ calm: true }, async (f) => {
    await clickRun(f, { stdout: MESSAGE });
    const c = padlockClass(f);
    assert.match(c, /is-unlocked/);
    assert.doesNotMatch(c, /is-breaking/);
    mock.timers.tick(500);
    assert.equal(dialogCount(f), 0);
  })
);

// Records each scare request and whether the diary window was open at that moment.
function scareSpy() {
  const spy = { calls: [], desktop: null };
  spy.fn = () => {
    const windows = spy.desktop ? spy.desktop.wm.getState().windows : {};
    spy.calls.push({ diaryOpen: "file:mira_diary.txt" in windows });
  };
  return spy;
}

test("the Wallpaper_Scare is requested once, only after the diary window opens", async () => {
  const spy = scareSpy();
  await withFlow({ requestWallpaperScare: spy.fn }, async (f) => {
    spy.desktop = f.desktop;
    await clickRun(f, { stdout: MESSAGE });
    assert.equal(spy.calls.length, 0, "no request right after the solve");
    mock.timers.tick(899); // normal motion close delay is 900 ms
    assert.equal(spy.calls.length, 0, "no request before the close delay ends");
    mock.timers.tick(1);
    assert.deepEqual(spy.calls, [{ diaryOpen: true }]);
    mock.timers.tick(10000);
    assert.equal(spy.calls.length, 1, "exactly one request");
  })();
});

test("no Wallpaper_Scare request if the desktop is destroyed during the delay", async () => {
  const spy = scareSpy();
  await withFlow({ requestWallpaperScare: spy.fn }, async (f) => {
    spy.desktop = f.desktop;
    await clickRun(f, { stdout: MESSAGE });
    mock.timers.tick(400);
    f.desktop.destroy();
    mock.timers.tick(5000);
    assert.equal(spy.calls.length, 0);
  })();
});

test(
  "a Chapter 1 solve shows and announces the puzzle success text once, never the tutorial text",
  withFlow({}, async (f) => {
    const tutorialText = buildFeedback({ type: "success" });
    assert.equal(tutorialText, "Password accepted. Welcome back, Mira.");
    await clickRun(f, { stdout: MESSAGE });
    assert.equal(feedbackText(f), "Access granted. mira_diary.txt is open.");
    mock.timers.tick(1200);
    const granted = f.announced.filter((t) => t === CHAPTER1_PUZZLE.successText);
    assert.equal(granted.length, 1, "success text announced exactly once");
    assert.ok(!f.announced.includes(tutorialText), "tutorial success text never announced");
  })
);
