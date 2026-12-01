// Catch-up for earlier progress (task 8.3): literal Catch_Up_Ids of migrated
// version 1 to 5 saves, the Desktop_Shown catch-up of version 6 saves on the
// shell runner, and a migrated level 6 save on the fake DOM Desktop.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { migrateProgress, deserializeProgress, defaultProgress } from "../src/game/progress.js";
import { THOUGHT_CATALOG } from "../src/game/thoughts.js";
import { mountDesktop } from "../src/os/desktop.js";
import { applyCalmMode } from "../src/os/controls.js";
import { createShellSim } from "./thoughtSim.js";
import { makeDoc } from "./fakeDom.js";

// ---- Saves ---------------------------------------------------------------------

const V1 = { version: 1, bootSeen: true, stickyDismissed: true, hintLevel: 1, tutorialComplete: true, calmMode: false };
const V2 = { ...V1, version: 2, chapter1Complete: true, chapter1HintLevel: 0 };
const V3 = { ...V2, version: 3, tutorialComplete: false, shownQuestIds: ["find-diary"] };
const V4 = {
  ...V3,
  version: 4,
  chapter2Complete: true,
  chapter2HintLevel: 2,
  chapter3Complete: false,
  chapter3HintLevel: 0,
};
const V5_LEVEL5 = {
  ...V4,
  version: 5,
  chapter3Complete: true,
  chapter4Complete: true,
  chapter4HintLevel: 0,
  chapter5Complete: true,
  chapter5HintLevel: 1,
  chapter6Complete: false,
  chapter6HintLevel: 0,
  endingChosen: null,
};
const V5_LEVEL6 = { ...V5_LEVEL5, chapter6Complete: true, endingChosen: "A" };

// Version 6 Progress at Chapter_Level `level` with the given shown thought ids.
function v6At(level, shownThoughtIds) {
  const p = defaultProgress();
  p.bootSeen = true;
  p.stickyDismissed = true;
  p.tutorialComplete = true;
  for (let n = 1; n <= 6; n++) p[`chapter${n}Complete`] = level >= n;
  p.shownThoughtIds = shownThoughtIds;
  return p;
}

const ALL_IDS = [
  "t-desktop", "t-diary", "t-teamlink", "t-messages", "t-underneath", "t-contacts",
  "t-checkaddress", "t-private", "t-lookdeeper", "t-doorlog", "t-trace", "t-choice",
];

// ---- Pure: literal Catch_Up_Ids of migrated saves (R8.1, R8.2, R8.3, R8.5) ------

test("a version 1 save with tutorialComplete catches up t-desktop only", () => {
  const p = migrateProgress(V1);
  assert.equal(p.version, 8);
  assert.deepEqual(p.shownThoughtIds, ["t-desktop"]);
});

test("a version 2 save at Chapter_Level 1 catches up t-desktop, t-diary, and t-teamlink", () => {
  assert.deepEqual(migrateProgress(V2).shownThoughtIds, ["t-desktop", "t-diary", "t-teamlink"]);
});

test("a version 3 save at Chapter_Level 1 without tutorialComplete still catches up t-desktop", () => {
  const p = migrateProgress(V3);
  assert.equal(p.tutorialComplete, false);
  assert.deepEqual(p.shownThoughtIds, ["t-desktop", "t-diary", "t-teamlink"]);
  assert.deepEqual(p.shownQuestIds, ["find-diary"]);
});

test("a version 4 save at Chapter_Level 2 catches up through t-underneath", () => {
  assert.deepEqual(migrateProgress(V4).shownThoughtIds, [
    "t-desktop", "t-diary", "t-teamlink", "t-messages", "t-underneath",
  ]);
});

test("a version 4 save with chapter3Complete but not chapter2Complete catches up only through t-teamlink", () => {
  const p = migrateProgress({ ...V4, chapter2Complete: false, chapter3Complete: true });
  assert.equal(p.chapter3Complete, true, "the flag itself is kept");
  assert.deepEqual(p.shownThoughtIds, ["t-desktop", "t-diary", "t-teamlink"]);
});

test("a version 5 save at Chapter_Level 5 catches up through t-doorlog", () => {
  assert.deepEqual(migrateProgress(V5_LEVEL5).shownThoughtIds, [
    "t-desktop", "t-diary", "t-teamlink", "t-messages", "t-underneath", "t-contacts",
    "t-checkaddress", "t-private", "t-lookdeeper", "t-doorlog",
  ]);
});

test("a version 5 save at Chapter_Level 6 catches up all twelve Thoughts in catalog order", () => {
  assert.deepEqual(migrateProgress(V5_LEVEL6).shownThoughtIds, ALL_IDS);
  assert.deepEqual(deserializeProgress(JSON.stringify(V5_LEVEL6)).shownThoughtIds, ALL_IDS);
});

test("a valid version 6 save keeps its stored list and gets no Catch_Up_Ids (R8.6)", () => {
  const p = migrateProgress(v6At(6, ["t-diary"]));
  assert.deepEqual(p.shownThoughtIds, ["t-diary"]);
});

// ---- Shell runner: Desktop_Shown catch-up of version 6 saves (R8.7, R8.8) ---------

const queuedIds = (sim) => sim.state().queue.map((e) => e.id);

test("a version 6 save at level 2 missing t-messages shows it 1000 ms after desktopShown", () => {
  const sim = createShellSim({ stored: v6At(2, ["t-desktop", "t-diary", "t-teamlink"]) });
  sim.notify({ type: "desktopShown" });
  assert.deepEqual(queuedIds(sim), ["t-messages"]);

  sim.advance(999);
  assert.deepEqual(sim.records.starts, [], "no bubble before the Thought_Delay");
  sim.advance(1);
  assert.deepEqual(sim.records.starts.map((s) => [s.id, s.t]), [["t-messages", 1000]]);
  assert.equal(sim.currentBubble().dataset.thoughtId, "t-messages");
  assert.deepEqual(sim.store.peek().shownThoughtIds, ["t-desktop", "t-diary", "t-teamlink", "t-messages"]);
});

test("a version 6 save with t-messages shown and t-underneath missing gets t-underneath back", () => {
  const sim = createShellSim({ stored: v6At(2, ["t-desktop", "t-diary", "t-teamlink", "t-messages"]) });
  sim.notify({ type: "desktopShown" });
  assert.deepEqual(queuedIds(sim), ["t-underneath"]);

  sim.advance(1000);
  assert.deepEqual(sim.records.starts.map((s) => [s.id, s.t]), [["t-underneath", 1000]]);
  assert.deepEqual(sim.store.peek().shownThoughtIds, [
    "t-desktop", "t-diary", "t-teamlink", "t-messages", "t-underneath",
  ]);
});

test("a Follower whose Leader is not shown is not caught up; it waits for its Leader's close", () => {
  // Level 1, only t-desktop shown: t-diary is caught up, t-teamlink is not.
  const sim = createShellSim({ stored: v6At(1, ["t-desktop"]) });
  sim.notify({ type: "desktopShown" });
  assert.deepEqual(queuedIds(sim), ["t-diary"], "t-teamlink is not queued by the catch-up");

  sim.advance(1000);
  assert.deepEqual(sim.records.starts.map((s) => s.id), ["t-diary"]);
  assert.ok(!queuedIds(sim).includes("t-teamlink"), "not queued while its Leader is visible");

  // t-diary closes at 8000 (7000 ms visible); t-teamlink follows 1000 ms later.
  sim.advance(7000);
  assert.deepEqual(sim.records.closes.map((c) => [c.id, c.t, c.reason]), [["t-diary", 8000, "timeout"]]);
  sim.advance(999);
  assert.equal(sim.records.starts.length, 1);
  sim.advance(1);
  assert.deepEqual(sim.records.starts.map((s) => [s.id, s.t]), [["t-diary", 1000], ["t-teamlink", 9000]]);
});

// ---- Migrated version 5 save at level 6: no bubble, twelve lines (R8.5, R6.7) ------

// Mounts a fake DOM Desktop from a Progress, as tests/thoughts.file.test.js does.
function mountFrom(progress) {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  const root = doc.createElement("div");
  let stored = structuredClone(progress);
  const desktop = mountDesktop(root, {
    doc,
    progress: structuredClone(progress),
    runner: {},
    loadProgress: () => structuredClone(stored),
    saveProgress: (p) => {
      stored = structuredClone(p);
    },
    screen: () => ({ width: 1280, height: 720 }),
    now: () => new Date(2026, 0, 15, 0, 7),
  });
  return { doc, desktop };
}

test("a migrated version 5 save at level 6 shows no bubble on load and the Thoughts_Window lists twelve lines", () => {
  const sim = createShellSim({ stored: JSON.stringify(V5_LEVEL6) });
  assert.deepEqual(sim.session().shownThoughtIds, ALL_IDS);
  assert.deepEqual(sim.state().shownIds, ALL_IDS);

  sim.notify({ type: "desktopShown" });
  sim.advance(20000);
  assert.deepEqual(sim.records.starts, [], "no Thought_Bubble for caught-up Thoughts");
  assert.deepEqual(sim.bubbleElements(), []);
  assert.deepEqual(sim.records.announcements, []);
  assert.deepEqual(sim.state().queue, []);

  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const { desktop } = mountFrom(sim.store.load());
  try {
    desktop.openFile("thoughts.txt");
    const win = desktop.element.querySelector('div.window[data-window-id="file:thoughts.txt"]');
    const article = win.find((e) => e.tagName === "ARTICLE");
    const lines = article.children.map((p) => p.textContent);
    assert.equal(lines.length, 12);
    assert.deepEqual(lines, ALL_IDS.map((id) => THOUGHT_CATALOG.find((t) => t.id === id).text));
  } finally {
    desktop.destroy();
    applyCalmMode(false);
    mock.timers.reset();
  }
});
