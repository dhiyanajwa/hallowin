// Note_Quest sequencing on the Quest_Engine (Requirement 9, Requirement 12.2k).
// Expected values come from requirements.md Requirement 9.1, not from the source.
// Engine runs use the pure reducer or the shared harness tests/questSim.js on a
// fake clock. The toast action cases at the end use the real Desktop and
// Quest_Notifier on tests/fakeDom.js with mocked timers. No browser, real
// storage, or real timers.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  QUEST_CATALOG,
  NOTE_QUEST_IDS,
  getQuest,
  validateQuestDefinition,
} from "../src/game/quests.js";
import {
  createQuestState,
  reduce,
  activeQuestId,
  NEXT_TOAST_GAP_MS,
  WALLPAPER_GAP_MS,
} from "../src/game/questEngine.js";
import { TYPING_WINDOW_MS } from "../src/game/scares.js";
import {
  defaultProgress,
  migrateProgress,
  serializeProgress,
  deserializeProgress,
} from "../src/game/progress.js";
import { runTimeline, shownOrder, maxVisible } from "./questSim.js";
import { mock } from "node:test";
import { makeDoc, keyEvent } from "./fakeDom.js";
import { mountDesktop } from "../src/os/desktop.js";
import { installQuestNotifier } from "../src/os/questNotifier.js";
import { applyCalmMode } from "../src/os/controls.js";
import { getNote } from "../src/game/pythonNotesCatalog.js";

// --- expected definitions (R9.1) ---

const TEXT = "Mira left a note about this.";

function noteDef(id, title, afterId, fileId, relevance) {
  return {
    id,
    kind: "learn",
    title,
    text: TEXT,
    trigger: { type: "afterNotification", afterId },
    action: { type: "openFile", fileId },
    relevance,
  };
}

const EXPECTED = [
  noteDef("note-print", "New note: print()", "find-diary", "01_print.txt", "note1Unlocked"),
  noteDef("note-variables", "New note: variables", "diary-unlocked", "02_variables.txt", "note2Unlocked"),
  noteDef("note-slicing", "New note: slicing", "messages-unlocked", "03_slicing.txt", "note3Unlocked"),
  noteDef("note-lists", "New note: lists", "contacts-unlocked", "04_lists.txt", "note4Unlocked"),
  noteDef("note-loops", "New note: for loops", "private-unlocked", "05_loops.txt", "note5Unlocked"),
  noteDef("note-if-else", "New note: if and else", "door-log-unlocked", "06_if_else.txt", "note6Unlocked"),
  noteDef("note-functions", "New note: functions", "trace-unlocked", "07_functions.txt", "note7Unlocked"),
];

const EXPECTED_IDS = EXPECTED.map((d) => d.id);

// Word lists of tests/quests.test.js and tests/quests.chapters.test.js, plus "notepad".
const BRAND_WORDS = [
  "microsoft", "windows", "outlook", "edge", "cortana", "office",
  "teams", "bing", "xbox", "onedrive", "skype", "copilot", "msn", "notepad",
];
const DARK_WORDS = [
  "kill", "killed", "murder", "murdered", "blood", "bloody", "dead", "die",
  "death", "gore", "stab", "stabbed", "corpse", "body", "knife", "weapon",
  "gun", "shoot", "strangle", "torture",
];
const THREAT_WORDS = ["threat", "hurt", "revenge", "punish", "warn", "watching", "hunt"];

function hasWord(str, word) {
  return new RegExp(`\\b${word}\\b`, "i").test(str);
}

// --- progress and chapter helpers ---

const FLAGS = [
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
];

const DESKTOP_SHOWN = Object.freeze({ type: "desktopShown" });

function fileEvent(fileId) {
  return { type: "fileOpenedAfterSolve", fileId };
}

// Full v8 Progress at a Chapter_Level, with Tutorial_Done unless told otherwise.
function atLevel(level, { ending = null, tutorialComplete = true, shownQuestIds = [] } = {}) {
  const p = { ...defaultProgress(), bootSeen: true, tutorialComplete, endingChosen: ending, shownQuestIds };
  FLAGS.forEach((key, i) => {
    p[key] = i < level;
  });
  return p;
}

// Each chapter's Success_Flow reward event, the quests it queues today, and its Note_Quest.
const CHAPTERS = [
  { level: 1, event: { type: "diaryOpenedAfterSolve" }, existing: ["diary-unlocked", "messages-db"], note: "note-variables" },
  { level: 2, event: fileEvent("messages.db"), existing: ["messages-unlocked", "contacts-zip"], note: "note-slicing" },
  { level: 3, event: fileEvent("contacts.zip"), existing: ["contacts-unlocked", "private-folder"], note: "note-lists" },
  { level: 4, event: fileEvent("Private/"), existing: ["private-unlocked", "door-log"], note: "note-loops" },
  { level: 5, event: fileEvent("door_log.csv"), existing: ["door-log-unlocked", "trace-exe"], note: "note-if-else" },
  { level: 6, event: fileEvent("trace.exe"), existing: ["trace-unlocked", "send-evidence"], note: "note-functions" },
];

// Non-note ids a player at `level` has seen in one playthrough (what an old save holds).
function chainIds(level) {
  return ["find-diary", "learn-print", ...CHAPTERS.slice(0, level).flatMap((c) => c.existing)];
}

// chainIds plus every Note_Quest unlocked at `level` (a version 7 playthrough).
function playedIds(level) {
  return [...chainIds(level), ...NOTE_QUEST_IDS.slice(0, level + 1)];
}

function ctx(progress) {
  return { now: 0, progress, typing: false };
}

function queueAfter(shownIds, event, progress) {
  return reduce(createQuestState({ shownIds }), event, ctx(progress)).queue;
}

function notesIn(ids) {
  return ids.filter((id) => NOTE_QUEST_IDS.includes(id));
}

function countOf(list, id) {
  return list.filter((x) => x === id).length;
}

// No step of a run ever has a Note_Quest as the Active_Quest (R9.13).
function assertNeverActive(result) {
  for (const entry of result.trace) {
    const active = activeQuestId(entry.state, entry.progress);
    assert.ok(!NOTE_QUEST_IDS.includes(active), `Active_Quest ${active} at t=${entry.t}`);
  }
}

// Every Note_Quest show starts with no hold in place, one toast at a time (R9.10).
function assertNoteShowsRespectHolds(result) {
  assert.ok(maxVisible(result.log) <= 1, "more than one toast visible");
  for (const show of result.log.filter((e) => e.type === "show" && NOTE_QUEST_IDS.includes(e.id))) {
    const entry = result.trace[show.seq];
    assert.equal(entry.state.dialogOpen, false, `${show.id} shown with a dialog open`);
    assert.equal(entry.state.wallpaperVisible, false, `${show.id} shown over the wallpaper toast`);
    assert.equal(entry.state.hidden, false, `${show.id} shown while hidden`);
    assert.equal(entry.typing, false, `${show.id} shown while typing`);
  }
}

// Seq of the first trace step whose input event has this type.
function stepSeq(result, type) {
  return result.trace.findIndex(
    (e) => e.kind === "step" && e.input && e.input.event && e.input.event.type === type,
  );
}

function showsOf(result, id) {
  return result.log.filter((e) => e.type === "show" && e.id === id);
}

// --- catalog entries (R9.1, R9.4, R9.5, R9.13, R9.15) ---

test("the seven Note_Quests are the last seven catalog entries, in R9.1 order", () => {
  assert.deepEqual(QUEST_CATALOG.slice(-7).map((d) => d.id), EXPECTED_IDS);
});

for (const expected of EXPECTED) {
  test(`${expected.id} has the exact R9.1 definition, validates, and is deeply frozen`, () => {
    const def = getQuest(expected.id);
    assert.notEqual(def, null);
    assert.deepEqual({ ...def }, expected);
    assert.deepEqual(validateQuestDefinition(def), []);
    assert.ok(Object.isFrozen(def), "definition not frozen");
    assert.ok(Object.isFrozen(def.trigger), "trigger not frozen");
    assert.ok(Object.isFrozen(def.action), "action not frozen");
  });
}

test("NOTE_QUEST_IDS is the frozen list of the seven ids in Quest_Catalog order", () => {
  assert.ok(Object.isFrozen(NOTE_QUEST_IDS));
  assert.deepEqual([...NOTE_QUEST_IDS], EXPECTED_IDS);
  const indexes = NOTE_QUEST_IDS.map((id) => QUEST_CATALOG.findIndex((d) => d.id === id));
  assert.ok(indexes.every((i) => i >= 0), "an id is missing from the catalog");
  assert.deepEqual(indexes, [...indexes].sort((a, b) => a - b));
});

test("the Quest_Catalog module still has no imports", () => {
  const source = readFileSync(new URL("../src/game/quests.js", import.meta.url), "utf8");
  assert.ok(!/^\s*import\s/m.test(source), "static import found");
  assert.ok(!/\bimport\s*\(/.test(source), "dynamic import found");
});

test("Note_Quests are of kind learn and no reminder points at them", () => {
  for (const id of NOTE_QUEST_IDS) assert.equal(getQuest(id).kind, "learn", id);
  for (const def of QUEST_CATALOG) {
    if (def.kind === "reminder") assert.ok(!NOTE_QUEST_IDS.includes(def.questId), def.id);
  }
});

test("Note_Quest titles and texts have no HTML, link, brand, gore, threat words, F12, or console", () => {
  for (const id of NOTE_QUEST_IDS) {
    const def = getQuest(id);
    for (const str of [def.title, def.text]) {
      assert.ok(!str.includes("<") && !str.includes(">"), str);
      assert.ok(!/https?:\/\/|www\./i.test(str), str);
      for (const word of [...BRAND_WORDS, ...DARK_WORDS, ...THREAT_WORDS]) {
        assert.ok(!hasWord(str, word), `"${word}" in "${str}"`);
      }
      assert.ok(!/f12/i.test(str), `"F12" in "${str}"`);
      assert.ok(!/console/i.test(str), `"console" in "${str}"`);
    }
  }
});

// --- fresh save after the tutorial (R9.6) ---

test("desktopShown on a fresh save with Tutorial_Done queues note-print directly after find-diary", () => {
  assert.deepEqual(queueAfter([], DESKTOP_SHOWN, atLevel(0)), ["find-diary", "note-print"]);
  // Without Tutorial_Done the queue is today's.
  assert.deepEqual(queueAfter([], DESKTOP_SHOWN, atLevel(0, { tutorialComplete: false })), ["find-diary"]);
});

test("on a fresh save the notifier shows find-diary, then note-print once it closes", () => {
  const result = runTimeline([{ event: DESKTOP_SHOWN }, { dt: 30_000 }], { progress: atLevel(0) });
  assert.deepEqual(result.enqueues.map((e) => e.id), ["find-diary", "note-print"]);
  assert.deepEqual(shownOrder(result), ["find-diary", "note-print"]);
  const close = result.log.find((e) => e.type === "close" && e.id === "find-diary");
  const [show] = showsOf(result, "note-print");
  assert.ok(show.seq > close.seq && show.t >= close.t + NEXT_TOAST_GAP_MS);
  assert.deepEqual(result.progress.shownQuestIds, ["find-diary", "note-print"]);
  assertNoteShowsRespectHolds(result);
  assertNeverActive(result);
});

// --- chapter Success_Flow reward events (R9.7) ---

for (const { level, event, existing, note } of CHAPTERS) {
  test(`Chapter ${level} reward queues ${note} directly after today's quests`, () => {
    // Today's queue: the same event with no Note_Quest relevant.
    const today = queueAfter([], event, atLevel(level, { tutorialComplete: false }));
    assert.deepEqual(today, existing);
    // Fresh engine state and a played-through one give the same order.
    assert.deepEqual(queueAfter([], event, atLevel(level)), [...today, note]);
    assert.deepEqual(queueAfter(playedIds(level - 1), event, atLevel(level)), [...existing, note]);
  });

  test(`Chapter ${level} reward shows ${note} after the existing toasts, one at a time`, () => {
    const progress = atLevel(level, { shownQuestIds: playedIds(level - 1) });
    const result = runTimeline([{ event }, { dt: 40_000 }], { progress });
    assert.deepEqual(shownOrder(result), [...existing, note]);
    const prevClose = result.log.find((e) => e.type === "close" && e.id === existing[existing.length - 1]);
    const [show] = showsOf(result, note);
    assert.ok(show.seq > prevClose.seq && show.t >= prevClose.t + NEXT_TOAST_GAP_MS);
    assertNoteShowsRespectHolds(result);
    assertNeverActive(result);
  });
}

// --- shown once across a reload (R9.9) ---

test("note-print shows once across a reload", () => {
  const result = runTimeline(
    [{ event: DESKTOP_SHOWN }, { dt: 30_000 }, { reload: true, event: DESKTOP_SHOWN }, { dt: 30_000 }],
    { progress: atLevel(0) },
  );
  assert.deepEqual(shownOrder(result), ["find-diary", "note-print"]);
  assert.ok(JSON.parse(result.saves[0].json).shownQuestIds.includes("note-print"));
  assert.equal(countOf(result.progress.shownQuestIds, "note-print"), 1);
});

for (const { level, event, existing, note } of CHAPTERS) {
  test(`${note} shows once across a reload and a repeated reward event`, () => {
    const progress = atLevel(level, { shownQuestIds: playedIds(level - 1) });
    const result = runTimeline(
      [
        { event },
        { dt: 40_000 },
        { reload: true, event: DESKTOP_SHOWN },
        { dt: 40_000 },
        { event },
        { dt: 40_000 },
      ],
      { progress },
    );
    assert.deepEqual(shownOrder(result), [...existing, note]);
    assert.ok(JSON.parse(result.saves[0].json).shownQuestIds.includes(note));
    assert.equal(countOf(result.progress.shownQuestIds, note), 1);
    assertNeverActive(result);
  });
}

// --- version 7 reload catch-up (R9.8) ---

test("a reload while note-print waits shows it through the desktopShown catch-up", () => {
  const result = runTimeline(
    [{ event: DESKTOP_SHOWN }, { dt: 1_000, reload: true, event: DESKTOP_SHOWN }, { dt: 30_000 }],
    { progress: atLevel(0) },
  );
  assert.deepEqual(shownOrder(result), ["find-diary", "note-print"]);
});

for (const { level, event, existing, note } of CHAPTERS) {
  test(`a reload while ${note} waits shows it after the chapter catch-up quest`, () => {
    const progress = atLevel(level, { shownQuestIds: playedIds(level - 1) });
    const result = runTimeline(
      [{ event }, { dt: 1_000, reload: true, event: DESKTOP_SHOWN }, { dt: 40_000 }],
      { progress },
    );
    assert.deepEqual(shownOrder(result), [...existing, note]);
    assertNoteShowsRespectHolds(result);
  });
}

// Today's desktopShown catch-up with nothing shown (tests/quests.late.test.js CATCH_UP).
const CATCH_UP = {
  0: ["find-diary"],
  1: ["messages-db"],
  2: ["contacts-zip"],
  3: ["private-folder"],
  4: ["door-log"],
  5: ["trace-exe"],
  6: ["send-evidence"],
};

const SHOWN_VARIANTS = {
  none: () => [],
  chain: (level) => chainIds(level),
  someNotes: () => NOTE_QUEST_IDS.filter((_, i) => i % 2 === 0),
};

for (let level = 0; level <= 6; level += 1) {
  test(`v7 desktopShown at level ${level} queues the missing Note_Quests in order after today's catch-up`, () => {
    for (const ending of [null, "B", "A"]) {
      for (const [name, makeIds] of Object.entries(SHOWN_VARIANTS)) {
        const label = `ending ${JSON.stringify(ending)}, ${name}`;
        const stored = makeIds(level);
        // Through the Progress_Store: a valid v8 save adds no catch-up ids (R10.3).
        const progress = deserializeProgress(serializeProgress(atLevel(level, { ending, shownQuestIds: stored })));
        assert.equal(progress.version, 8, label);
        assert.deepEqual(progress.shownQuestIds, stored, label);

        const today = queueAfter(stored, DESKTOP_SHOWN, { ...progress, tutorialComplete: false });
        if (name === "none") {
          assert.deepEqual(today, level === 6 && ending === "A" ? [] : CATCH_UP[level], label);
        }
        const missing = NOTE_QUEST_IDS.slice(0, level + 1).filter((id) => !stored.includes(id));
        assert.deepEqual(queueAfter(progress.shownQuestIds, DESKTOP_SHOWN, progress), [...today, ...missing], label);
      }
    }
  });
}

// --- migrated version 1 to 6 saves: no flood (R9.8, R12.2k) ---

const ENDINGS_BY_VERSION = { 1: [null], 2: [null], 3: [null], 4: [null], 5: [null, "A", "B"], 6: [null, "A", "B"] };

for (let version = 1; version <= 6; version += 1) {
  test(`a migrated version ${version} save queues no Note_Quest on desktopShown at every Chapter_Level`, () => {
    for (let level = 0; level <= 6; level += 1) {
      for (const tutorialComplete of [true, false]) {
        for (const ending of ENDINGS_BY_VERSION[version]) {
          const label = `v${version}, level ${level}, tutorial ${tutorialComplete}, ending ${JSON.stringify(ending)}`;
          const save = { ...atLevel(level, { ending, tutorialComplete, shownQuestIds: chainIds(level) }), version };
          const migrated = migrateProgress(save);
          // A valid save that migrated, not one replaced with defaults.
          assert.equal(migrated.version, 8, label);
          assert.equal(migrated.bootSeen, true, label);
          assert.equal(migrated.tutorialComplete, tutorialComplete, label);

          assert.deepEqual(notesIn(queueAfter(migrated.shownQuestIds, DESKTOP_SHOWN, migrated)), [], label);
          const run = runTimeline([{ event: DESKTOP_SHOWN }, { dt: 100_000 }], { progress: migrated });
          assert.deepEqual(notesIn(run.enqueues.map((e) => e.id)), [], label);
          assert.deepEqual(notesIn(shownOrder(run)), [], label);
        }
      }
    }
  });
}

// --- never the Active_Quest (R9.13) ---

test("a shown Note_Quest is never the Active_Quest", () => {
  for (const id of NOTE_QUEST_IDS) {
    for (let level = 0; level <= 6; level += 1) {
      assert.equal(activeQuestId(createQuestState({ shownIds: [id] }), atLevel(level)), null, `${id} at ${level}`);
    }
  }
  assert.equal(activeQuestId(createQuestState({ shownIds: ["find-diary", "note-print"] }), atLevel(0)), "find-diary");
  const atOne = createQuestState({ shownIds: [...chainIds(1), "note-print", "note-variables"] });
  assert.equal(activeQuestId(atOne, atLevel(1)), "messages-db");
});

test("the find-diary idle reminder still follows after note-print", () => {
  const result = runTimeline([{ event: DESKTOP_SHOWN }, { dt: 100_000 }], { progress: atLevel(0) });
  assert.deepEqual(shownOrder(result), ["find-diary", "note-print", "find-diary-reminder"]);
  assertNeverActive(result);
});

// --- Calm_Mode (R9.12) ---

const CALM_CASES = [
  { name: "note-print", timeline: [{ event: DESKTOP_SHOWN }, { dt: 30_000 }], progress: atLevel(0), note: "note-print" },
  ...CHAPTERS.map(({ level, event, note }) => ({
    name: note,
    timeline: [{ event }, { dt: 40_000 }],
    progress: atLevel(level, { shownQuestIds: playedIds(level - 1) }),
    note,
  })),
];

for (const { name, timeline, progress, note } of CALM_CASES) {
  test(`${name} shows in Calm_Mode exactly as with Calm_Mode off`, () => {
    const calm = runTimeline(timeline, { calm: true, progress: { ...progress, calmMode: true } });
    const off = runTimeline(timeline, { calm: false, progress: { ...progress, calmMode: false } });
    assert.equal(showsOf(calm, note).length, 1);
    assert.deepEqual(calm.log, off.log);
  });
}

// --- the existing holds (R9.10) ---

// Level 1 save where desktopShown queues only note-variables.
function holdProgress() {
  return atLevel(1, { shownQuestIds: [...chainIds(1), "note-print"] });
}

test("hold setup: desktopShown queues only note-variables", () => {
  const result = runTimeline([{ event: DESKTOP_SHOWN }, { dt: 1_000 }], { progress: holdProgress() });
  assert.deepEqual(result.enqueues.map((e) => e.id), ["note-variables"]);
  assert.deepEqual(shownOrder(result), ["note-variables"]);
});

test("a Note_Quest waits while a dialog is open", () => {
  const result = runTimeline(
    [
      { event: { type: "dialogOpened" } },
      { dt: 10, event: DESKTOP_SHOWN },
      { dt: 30_000 },
      { event: { type: "dialogClosed" } },
      { dt: 1_000 },
    ],
    { progress: holdProgress() },
  );
  const shows = showsOf(result, "note-variables");
  assert.equal(shows.length, 1);
  assert.equal(shows[0].seq, stepSeq(result, "dialogClosed"));
  assertNoteShowsRespectHolds(result);
});

test("a Note_Quest waits while the player is typing", () => {
  const timeline = [{ keystroke: true }, { dt: 10, event: DESKTOP_SHOWN }];
  for (let i = 0; i < 5; i += 1) timeline.push({ dt: 500, keystroke: true });
  timeline.push({ dt: 10_000 });
  const result = runTimeline(timeline, { progress: holdProgress() });
  const lastKey = result.keystrokes[result.keystrokes.length - 1].t;
  const shows = showsOf(result, "note-variables");
  assert.equal(shows.length, 1);
  assert.ok(shows[0].t >= lastKey + TYPING_WINDOW_MS, `shown at ${shows[0].t}, last key ${lastKey}`);
  assertNoteShowsRespectHolds(result);
});

test("a Note_Quest waits while the Wallpaper_Scare_Toast is visible and for its gap", () => {
  const result = runTimeline(
    [
      { event: { type: "wallpaperShown" } },
      { dt: 10, event: DESKTOP_SHOWN },
      { dt: 30_000 },
      { event: { type: "wallpaperClosed" } },
      { dt: 5_000 },
    ],
    { progress: holdProgress() },
  );
  const closedAt = result.trace[stepSeq(result, "wallpaperClosed")].t;
  const shows = showsOf(result, "note-variables");
  assert.equal(shows.length, 1);
  assert.ok(shows[0].t >= closedAt + WALLPAPER_GAP_MS, `shown at ${shows[0].t}`);
  assertNoteShowsRespectHolds(result);
});

test("a Note_Quest waits while the page is hidden", () => {
  const result = runTimeline(
    [
      { event: { type: "visibility", hidden: true } },
      { dt: 10, event: DESKTOP_SHOWN },
      { dt: 30_000 },
      { event: { type: "visibility", hidden: false } },
      { dt: 1_000 },
    ],
    { progress: holdProgress() },
  );
  const shows = showsOf(result, "note-variables");
  assert.equal(shows.length, 1);
  const visibleSeq = result.trace.findIndex(
    (e) => e.kind === "step" && e.input && e.input.event && e.input.event.hidden === false,
  );
  assert.equal(shows[0].seq, visibleSeq);
  assertNoteShowsRespectHolds(result);
});

// --- the Quest_Toast action opens the Note_Window (R9.11, R12.2k) ---

// The real Desktop and Quest_Notifier wired as in src/main.js, on one fake
// store and the node:test fake clock. `openFileCalls` records every call the
// notifier makes to the Desktop's openFile, which it then forwards.
function toastEnv(saved) {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  let raw = serializeProgress(saved);
  const store = {
    load: () => deserializeProgress(raw),
    save: (p) => {
      raw = serializeProgress(p);
    },
  };
  const runner = {
    status: "ready",
    onStatusChange: null,
    run: () => Promise.resolve({ stdout: "" }),
    restart: () => Promise.resolve(),
  };
  const root = doc.createElement("div");
  let quests = null;
  const notify = (event) => {
    if (quests) quests.notify(event);
  };
  const desktop = mountDesktop(root, {
    doc,
    announce: () => {},
    onReset: () => {},
    runner,
    loadProgress: store.load,
    saveProgress: store.save,
    playSuccessChime: () => {},
    requestWallpaperScare: () => {},
    onDesktopShown: () => notify({ type: "desktopShown" }),
    onAppOpened: (appId) => notify({ type: "appOpened", appId }),
    onDialogOpen: () => notify({ type: "dialogOpened" }),
    onDialogClose: () => notify({ type: "dialogClosed" }),
  });
  const openFileCalls = [];
  quests = installQuestNotifier({
    toastHost: desktop.toastHost,
    announce: () => {},
    isTyping: () => false,
    loadProgress: store.load,
    saveProgress: store.save,
    getProgress: () => desktop.getProgress(),
    openApp: desktop.openApp,
    openFile: (fileId) => {
      openFileCalls.push(fileId);
      return desktop.openFile(fileId);
    },
    focusFallback: desktop.focusIconGrid,
    isWallpaperToastVisible: () => false,
    doc,
  });
  return {
    doc,
    root,
    desktop,
    quests,
    openFileCalls,
    stored: () => deserializeProgress(raw),
    destroy() {
      quests.destroy();
      desktop.destroy();
    },
  };
}

const withToastEnv = (saved, fn) => async () => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1_000_000 });
  const env = toastEnv(saved);
  try {
    await fn(env);
  } finally {
    env.destroy();
    applyCalmMode(false);
    mock.timers.reset();
  }
};

const flushAll = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};
const hasClass = (name) => (e) => (e.className || "").split(/\s+/).includes(name);
const shownToast = (env) => env.desktop.toastHost.children.find(hasClass("quest-toast")) || null;

// With `questId`'s toast visible: activate it and check the Note_Window opened.
async function activateAndCheck(env, questId, how) {
  const toast = shownToast(env);
  assert.ok(toast, `${questId} toast visible`);
  assert.equal(toast.dataset.questId, questId);
  const fileName = getQuest(questId).action.fileId;
  const winId = `note:${fileName}`;
  assert.equal(env.desktop.wm.getState().windows[winId], undefined, "no Note_Window before");

  const body = toast.querySelector(".quest-toast__body");
  if (how === "enter") body.dispatch("keydown", keyEvent("Enter"));
  else body.dispatch("click");
  await flushAll();

  assert.deepEqual(env.openFileCalls, [fileName], "openFile called once with the Note_File_Name");
  const state = env.desktop.wm.getState();
  assert.ok(state.windows[winId], `${winId} opened`);
  assert.equal(state.windows[winId].title, fileName);
  assert.equal(state.focusedId, winId);
  const noteWindows = Object.keys(state.windows).filter((id) => id.startsWith("note:"));
  assert.deepEqual(noteWindows, [winId], "only that Note's window");
  const title = env.root.find(hasClass("python-note__title"));
  assert.ok(title, "Note_Window content rendered");
  assert.equal(title.textContent, getNote(fileName).title);
  assert.equal(shownToast(env), null, "the toast closed");
  assert.ok(env.stored().shownQuestIds.includes(questId));
}

test(
  "activating the note-print toast on a fresh tutorial-done save opens 01_print.txt",
  withToastEnv({ ...atLevel(0), stickyDismissed: true }, async (env) => {
    env.desktop.markShown();
    await flushAll();
    assert.equal(shownToast(env).dataset.questId, "find-diary");
    shownToast(env).querySelector(".toast__close").dispatch("click");
    mock.timers.tick(NEXT_TOAST_GAP_MS);
    await flushAll();
    await activateAndCheck(env, "note-print", "click");
  }),
);

test(
  "activating a waiting note-variables toast with Enter after a v7 reload opens 02_variables.txt",
  withToastEnv(
    { ...atLevel(1, { shownQuestIds: [...chainIds(1), "note-print"] }), stickyDismissed: true },
    async (env) => {
      env.desktop.markShown();
      await flushAll();
      await activateAndCheck(env, "note-variables", "enter");
    },
  ),
);
