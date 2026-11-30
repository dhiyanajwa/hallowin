import { test } from "node:test";
import assert from "node:assert/strict";
import {
  QUEST_CATALOG,
  QUEST_IDS,
  RELEVANCE,
  getQuest,
  validateQuestDefinition,
} from "../src/game/quests.js";
import { createQuestState, reduce } from "../src/game/questEngine.js";
import { normalizeShownIds } from "../src/game/progress.js";

// Expected Chapter 2 and 3 entries. Values come from R9.1 to R9.7 and
// design.md "Quest_Definitions", not from the source file.
const EXPECTED = [
  {
    id: "messages-db",
    kind: "quest",
    title: "New Quest: messages.db",
    text: "Read the signature backwards.",
    trigger: { type: "afterNotification", afterId: "diary-unlocked" },
    relevance: "chapter2Pending",
  },
  {
    id: "messages-unlocked",
    kind: "complete",
    title: "Quest complete: messages.db",
    text: "Read the late-night messages.",
    trigger: { type: "fileOpenedAfterSolve", fileId: "messages.db" },
    action: { type: "openFile", fileId: "messages.db" },
  },
  {
    id: "contacts-zip",
    kind: "quest",
    title: "New Quest: contacts.zip",
    text: "Find the contact who never replied.",
    trigger: { type: "afterNotification", afterId: "messages-unlocked" },
    action: { type: "openFile", fileId: "contacts.zip" },
    relevance: "chapter3Pending",
  },
  {
    id: "contacts-unlocked",
    kind: "complete",
    title: "Quest complete: contacts.zip",
    text: "See who is on Mira's list.",
    trigger: { type: "fileOpenedAfterSolve", fileId: "contacts.zip" },
    action: { type: "openFile", fileId: "contacts.zip" },
  },
  {
    id: "private-folder",
    kind: "quest",
    title: "New Quest: Private/",
    text: "Join the path pieces with a for loop.",
    trigger: { type: "afterNotification", afterId: "contacts-unlocked" },
    relevance: "chapter4Pending",
  },
  {
    id: "private-unlocked",
    kind: "complete",
    title: "Quest complete: Private/",
    text: "Look at the design file's details.",
    trigger: { type: "fileOpenedAfterSolve", fileId: "Private/" },
    action: { type: "openFile", fileId: "Private/" },
  },
  {
    id: "door-log",
    kind: "quest",
    title: "New Quest: door_log.csv",
    text: "Find the entry that needs an alert.",
    trigger: { type: "afterNotification", afterId: "private-unlocked" },
    action: { type: "openFile", fileId: "door_log.csv" },
    relevance: "chapter5Pending",
  },
  {
    id: "door-log-unlocked",
    kind: "complete",
    title: "Quest complete: door_log.csv",
    text: "Read what happened on Halloween night.",
    trigger: { type: "fileOpenedAfterSolve", fileId: "door_log.csv" },
    action: { type: "openFile", fileId: "door_log.csv" },
  },
  {
    id: "trace-exe",
    kind: "quest",
    title: "New Quest: trace.exe",
    text: "Write a function that returns the login source.",
    trigger: { type: "afterNotification", afterId: "door-log-unlocked" },
    action: { type: "openFile", fileId: "trace.exe" },
    relevance: "chapter6Pending",
  },
  {
    id: "countdown-ended",
    kind: "quest",
    title: "Hint: trace.exe",
    text: "The timer stopped. Open trace.exe to see who keeps logging in.",
    trigger: { type: "countdownEnded" },
    action: { type: "openFile", fileId: "trace.exe" },
    relevance: "chapter6Pending",
  },
  {
    id: "trace-unlocked",
    kind: "complete",
    title: "Quest complete: trace.exe",
    text: "See where every login came from.",
    trigger: { type: "fileOpenedAfterSolve", fileId: "trace.exe" },
    action: { type: "openFile", fileId: "trace.exe" },
  },
  {
    id: "send-evidence",
    kind: "quest",
    title: "New Quest: Send the evidence",
    text: "Open send_evidence.exe and choose what to do.",
    trigger: { type: "afterNotification", afterId: "trace-unlocked" },
    action: { type: "openFile", fileId: "send_evidence.exe" },
    relevance: "evidencePending",
  },
];

const CATALOG_ORDER = [
  "find-diary",
  "learn-print",
  "diary-unlocked",
  "messages-db",
  "find-diary-reminder",
  "messages-unlocked",
  "contacts-zip",
  "contacts-unlocked",
  "private-folder",
  "private-unlocked",
  "door-log",
  "door-log-unlocked",
  "trace-exe",
  "countdown-ended",
  "trace-unlocked",
  "send-evidence",
  "note-print",
  "note-variables",
  "note-slicing",
  "note-lists",
  "note-loops",
  "note-if-else",
  "note-functions",
];

const NEW_IDS = ["messages-unlocked", "contacts-zip", "contacts-unlocked", "private-folder"];

// Same word lists as tests/quests.test.js.
const BRAND_WORDS = [
  "microsoft", "windows", "outlook", "edge", "cortana", "office",
  "teams", "bing", "xbox", "onedrive", "skype", "copilot", "msn",
];
const DARK_WORDS = [
  "kill", "killed", "murder", "murdered", "blood", "bloody", "dead", "die",
  "death", "gore", "stab", "stabbed", "corpse", "body", "knife", "weapon",
  "gun", "shoot", "strangle", "torture",
];
// Threat words (R9.14).
const THREAT_WORDS = ["threat", "hurt", "revenge", "punish", "warn", "watching", "hunt"];

function hasWord(str, word) {
  return new RegExp(`\\b${word}\\b`, "i").test(str);
}

// Progress at a chapter level, built along the chain.
const LEVEL = {
  0: { chapter1Complete: false, chapter2Complete: false, chapter3Complete: false },
  1: { chapter1Complete: true, chapter2Complete: false, chapter3Complete: false },
  2: { chapter1Complete: true, chapter2Complete: true, chapter3Complete: false },
  3: { chapter1Complete: true, chapter2Complete: true, chapter3Complete: true },
};

function ctx(progress) {
  return { now: 0, progress, typing: false };
}

// --- catalog entries (R9.1 to R9.7) ---

test("catalog keeps the full order with the new entries appended", () => {
  assert.deepEqual(QUEST_CATALOG.map((d) => d.id), CATALOG_ORDER);
  assert.deepEqual([...QUEST_IDS], CATALOG_ORDER);
});

for (const expected of EXPECTED) {
  test(`${expected.id} has the exact kind, title, text, trigger, action and relevance`, () => {
    const def = getQuest(expected.id);
    assert.notEqual(def, null);
    assert.deepEqual({ ...def }, expected);
    assert.deepEqual(validateQuestDefinition(def), []);
  });
}

// --- Relevance_Conditions over all eight flag combinations (R9.16, R9.17, R9.18) ---

for (const c1 of [false, true]) {
  for (const c2 of [false, true]) {
    for (const c3 of [false, true]) {
      const p = { chapter1Complete: c1, chapter2Complete: c2, chapter3Complete: c3 };
      test(`relevance for ${JSON.stringify(p)}`, () => {
        // Glossary chain: a later flag counts only when every earlier one holds.
        const done1 = c1;
        const done2 = done1 && c2;
        const done3 = done2 && c3;
        assert.equal(RELEVANCE.chapter1Complete(p), done1);
        assert.equal(RELEVANCE.chapter1Incomplete(p), !done1);
        assert.equal(RELEVANCE.chapter2Pending(p), done1 && !done2);
        assert.equal(RELEVANCE.chapter3Pending(p), done2 && !done3);
        assert.equal(RELEVANCE.chapter4Pending(p), done3);
      });
    }
  }
}

test("chapter1Complete holds for every combination with chapter1Complete true", () => {
  for (const c2 of [false, true]) {
    for (const c3 of [false, true]) {
      const p = { chapter1Complete: true, chapter2Complete: c2, chapter3Complete: c3 };
      assert.equal(RELEVANCE.chapter1Complete(p), true, JSON.stringify(p));
      assert.equal(RELEVANCE.chapter1Incomplete(p), false, JSON.stringify(p));
    }
  }
  assert.equal(RELEVANCE.chapter1Complete(LEVEL[3]), true);
});

test("later flags without chapter1Complete make every new condition false", () => {
  const p = { chapter1Complete: false, chapter2Complete: true, chapter3Complete: true };
  assert.equal(RELEVANCE.chapter2Pending(p), false);
  assert.equal(RELEVANCE.chapter3Pending(p), false);
  assert.equal(RELEVANCE.chapter4Pending(p), false);
  assert.equal(RELEVANCE.chapter1Incomplete(p), true);
});

// --- validateQuestDefinition (R9.3, R9.16) ---

function baseDef(overrides = {}) {
  return {
    id: "x",
    kind: "quest",
    title: "Title",
    text: "Text",
    trigger: { type: "desktopShown" },
    ...overrides,
  };
}

test("validateQuestDefinition accepts the chapter relevance names", () => {
  for (const name of ["chapter2Pending", "chapter3Pending", "chapter4Pending", "chapter1Complete"]) {
    assert.deepEqual(validateQuestDefinition(baseDef({ relevance: name })), [], name);
  }
});

test("validateQuestDefinition reports a fileOpenedAfterSolve trigger without a string fileId", () => {
  const triggers = [
    { type: "fileOpenedAfterSolve" },
    { type: "fileOpenedAfterSolve", fileId: 42 },
    { type: "fileOpenedAfterSolve", fileId: null },
  ];
  for (const trigger of triggers) {
    const problems = validateQuestDefinition(baseDef({ trigger }));
    assert.ok(problems.length > 0, JSON.stringify(trigger));
  }
  const ok = baseDef({ trigger: { type: "fileOpenedAfterSolve", fileId: "messages.db" } });
  assert.deepEqual(validateQuestDefinition(ok), []);
});

// --- Quest_Engine (R9.8, R9.10, R9.11) ---

test('fileOpenedAfterSolve("messages.db") at level 2 queues messages-unlocked then contacts-zip', () => {
  const s = reduce(createQuestState(), { type: "fileOpenedAfterSolve", fileId: "messages.db" }, ctx(LEVEL[2]));
  assert.deepEqual(s.queue, ["messages-unlocked", "contacts-zip"]);
});

test('fileOpenedAfterSolve("contacts.zip") at level 3 queues contacts-unlocked then private-folder', () => {
  const s = reduce(createQuestState(), { type: "fileOpenedAfterSolve", fileId: "contacts.zip" }, ctx(LEVEL[3]));
  assert.deepEqual(s.queue, ["contacts-unlocked", "private-folder"]);
});

test("a non-matching or non-string fileId queues nothing", () => {
  const fileIds = ["mira_diary.txt", "note.txt", "unknown.txt", "", 42, null, undefined, {}];
  for (const level of [1, 2, 3]) {
    const s0 = createQuestState();
    for (const fileId of fileIds) {
      const s = reduce(s0, { type: "fileOpenedAfterSolve", fileId }, ctx(LEVEL[level]));
      assert.deepEqual(s.queue, [], `${String(fileId)} at level ${level}`);
    }
    const missing = reduce(s0, { type: "fileOpenedAfterSolve" }, ctx(LEVEL[level]));
    assert.deepEqual(missing.queue, [], `missing fileId at level ${level}`);
  }
});

// Catch-up after a reload. Leaders need not be in shownIds: the catch-up offers
// every afterNotification def and relevance alone decides. Both setups are checked.
test("desktopShown at level 2 queues only contacts-zip", () => {
  const fresh = reduce(createQuestState(), { type: "desktopShown" }, ctx(LEVEL[2]));
  assert.deepEqual(fresh.queue, ["contacts-zip"]);
  const earlier = ["find-diary", "learn-print", "diary-unlocked", "messages-db", "messages-unlocked"];
  const reloaded = reduce(createQuestState({ shownIds: earlier }), { type: "desktopShown" }, ctx(LEVEL[2]));
  assert.deepEqual(reloaded.queue, ["contacts-zip"]);
});

test("desktopShown at level 3 queues only private-folder", () => {
  const fresh = reduce(createQuestState(), { type: "desktopShown" }, ctx(LEVEL[3]));
  assert.deepEqual(fresh.queue, ["private-folder"]);
  const earlier = [
    "find-diary", "learn-print", "diary-unlocked", "messages-db",
    "messages-unlocked", "contacts-zip", "contacts-unlocked",
  ];
  const reloaded = reduce(createQuestState({ shownIds: earlier }), { type: "desktopShown" }, ctx(LEVEL[3]));
  assert.deepEqual(reloaded.queue, ["private-folder"]);
});

test("nothing is queued when the ids are already shown", () => {
  const cases = [
    { shown: ["messages-unlocked", "contacts-zip"], event: { type: "fileOpenedAfterSolve", fileId: "messages.db" }, level: 2 },
    { shown: ["contacts-unlocked", "private-folder"], event: { type: "fileOpenedAfterSolve", fileId: "contacts.zip" }, level: 3 },
    { shown: ["contacts-zip"], event: { type: "desktopShown" }, level: 2 },
    { shown: ["private-folder"], event: { type: "desktopShown" }, level: 3 },
  ];
  for (const { shown, event, level } of cases) {
    const s = reduce(createQuestState({ shownIds: shown }), event, ctx(LEVEL[level]));
    assert.deepEqual(s.queue, [], `${JSON.stringify(event)} at level ${level}`);
  }
});

// --- reminders, shown ids, visible text (R9.12, R9.14, R9.15) ---

test("no reminder entry points at a new quest id", () => {
  for (const def of QUEST_CATALOG) {
    if (def.kind === "reminder") assert.ok(!NEW_IDS.includes(def.questId), def.id);
  }
});

test("normalizeShownIds keeps the four new ids", () => {
  assert.deepEqual(normalizeShownIds([...NEW_IDS]), NEW_IDS);
  assert.deepEqual(normalizeShownIds(["nope", ...NEW_IDS, "contacts-zip"]), NEW_IDS);
});

test("new visible strings have no HTML, links, brand, gore or threat words", () => {
  for (const { id } of EXPECTED) {
    const def = getQuest(id);
    for (const str of [def.title, def.text]) {
      assert.ok(!str.includes("<") && !str.includes(">"), str);
      assert.ok(!/https?:\/\/|www\./i.test(str), str);
      for (const word of [...BRAND_WORDS, ...DARK_WORDS, ...THREAT_WORDS]) {
        assert.ok(!hasWord(str, word), `"${word}" in "${str}"`);
      }
    }
  }
});
