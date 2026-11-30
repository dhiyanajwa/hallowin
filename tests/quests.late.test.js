import { test } from "node:test";
import assert from "node:assert/strict";
import {
  QUEST_CATALOG,
  QUEST_IDS,
  QUEST_TRIGGERS,
  RELEVANCE,
  getQuest,
  validateQuestDefinition,
} from "../src/game/quests.js";
import { createQuestState, reduce } from "../src/game/questEngine.js";
import { normalizeShownIds } from "../src/game/progress.js";

// Expected new and changed entries. Values come from R15.1, R15.4 and
// design.md "Quest_Definitions", not from the source file.
const CHANGED = {
  id: "private-folder",
  kind: "quest",
  title: "New Quest: Private/",
  text: "Join the path pieces with a for loop.",
  trigger: { type: "afterNotification", afterId: "contacts-unlocked" },
  relevance: "chapter4Pending",
};

const NEW_DEFS = [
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

const NEW_IDS = NEW_DEFS.map((d) => d.id);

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
  ...NEW_IDS,
  "note-print",
  "note-variables",
  "note-slicing",
  "note-lists",
  "note-loops",
  "note-if-else",
  "note-functions",
];

// Same word lists as tests/quests.test.js and tests/quests.chapters.test.js, plus "notepad".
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

const FLAGS = [
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
];

// Progress at a Chapter_Level: the first `level` flags true, the rest false.
function atLevel(level, endingChosen = null) {
  const p = {};
  FLAGS.forEach((key, i) => {
    p[key] = i < level;
  });
  p.endingChosen = endingChosen;
  return p;
}

const ENDINGS = ["A", "B", null, "Z"];

function ctx(progress) {
  return { now: 0, progress, typing: false };
}

// --- catalog entries (R15.1, R15.3, R15.4, R15.13) ---

test("catalog keeps the full order with the seven entries and the seven Note_Quests appended", () => {
  assert.deepEqual(QUEST_CATALOG.map((d) => d.id), CATALOG_ORDER);
  assert.deepEqual([...QUEST_IDS], CATALOG_ORDER);
  assert.equal(new Set(QUEST_IDS).size, QUEST_IDS.length);
});

for (const expected of [CHANGED, ...NEW_DEFS]) {
  test(`${expected.id} has the exact kind, title, text, trigger, action and relevance`, () => {
    const def = getQuest(expected.id);
    assert.notEqual(def, null);
    assert.deepEqual({ ...def }, expected);
    assert.deepEqual(validateQuestDefinition(def), []);
    assert.ok(Object.isFrozen(def) && Object.isFrozen(def.trigger), expected.id);
  });
}

test("every catalog entry passes validateQuestDefinition", () => {
  for (const def of QUEST_CATALOG) assert.deepEqual(validateQuestDefinition(def), [], def.id);
});

test("countdownEnded is a Quest_Trigger with no target field", () => {
  assert.ok(QUEST_TRIGGERS.includes("countdownEnded"));
  const def = { id: "x", kind: "quest", title: "T", text: "X", trigger: { type: "countdownEnded" } };
  assert.deepEqual(validateQuestDefinition(def), []);
});

test("validateQuestDefinition accepts the three new relevance names", () => {
  for (const name of ["chapter5Pending", "chapter6Pending", "evidencePending"]) {
    const def = { id: "x", kind: "quest", title: "T", text: "X", trigger: { type: "desktopShown" }, relevance: name };
    assert.deepEqual(validateQuestDefinition(def), [], name);
  }
});

// --- Relevance_Conditions at every level and ending (R15.2, R15.5, R15.6, R15.7) ---

for (let level = 0; level <= 6; level += 1) {
  for (const ending of ENDINGS) {
    test(`relevance at level ${level} with endingChosen ${JSON.stringify(ending)}`, () => {
      const p = atLevel(level, ending);
      assert.equal(RELEVANCE.chapter1Incomplete(p), level === 0);
      assert.equal(RELEVANCE.chapter1Complete(p), level >= 1);
      assert.equal(RELEVANCE.chapter2Pending(p), level === 1);
      assert.equal(RELEVANCE.chapter3Pending(p), level === 2);
      assert.equal(RELEVANCE.chapter4Pending(p), level === 3);
      assert.equal(RELEVANCE.chapter5Pending(p), level === 4);
      assert.equal(RELEVANCE.chapter6Pending(p), level === 5);
      assert.equal(RELEVANCE.evidencePending(p), level === 6 && ending !== "A");
    });
  }
}

test("chapter4Pending is false at levels 4 to 6", () => {
  for (const level of [4, 5, 6]) {
    for (const ending of ENDINGS) {
      assert.equal(RELEVANCE.chapter4Pending(atLevel(level, ending)), false, `level ${level}`);
    }
  }
});

test("later flags without earlier ones do not count", () => {
  const p = { ...atLevel(3), chapter5Complete: true, chapter6Complete: true, endingChosen: "B" };
  assert.equal(RELEVANCE.chapter4Pending(p), true);
  assert.equal(RELEVANCE.chapter5Pending(p), false);
  assert.equal(RELEVANCE.chapter6Pending(p), false);
  assert.equal(RELEVANCE.evidencePending(p), false);
  const typed = { ...atLevel(4), chapter5Complete: "true", chapter6Complete: 1 };
  assert.equal(RELEVANCE.chapter6Pending(typed), false);
  assert.equal(RELEVANCE.chapter5Pending(typed), true);
});

test("non-object Progress returns booleans without throwing", () => {
  for (const p of [null, undefined, 42, "x", true, Symbol("s"), () => {}]) {
    for (const [name, fn] of Object.entries(RELEVANCE)) {
      const out = fn(p);
      assert.equal(typeof out, "boolean", `${name} on ${String(p)}`);
    }
    assert.equal(RELEVANCE.chapter5Pending(p), false);
    assert.equal(RELEVANCE.chapter6Pending(p), false);
    assert.equal(RELEVANCE.evidencePending(p), false);
  }
});

test("throwing getters return booleans and stop the chapter count", () => {
  const boom = () => {
    throw new Error("boom");
  };
  // Throws on chapter5Complete: the level stays at 4.
  const at4 = atLevel(4);
  Object.defineProperty(at4, "chapter5Complete", { get: boom });
  assert.equal(RELEVANCE.chapter5Pending(at4), true);
  assert.equal(RELEVANCE.chapter6Pending(at4), false);
  assert.equal(RELEVANCE.evidencePending(at4), false);

  // Throws on endingChosen at level 6: unreadable counts as not "A".
  const at6 = atLevel(6);
  Object.defineProperty(at6, "endingChosen", { get: boom });
  assert.equal(RELEVANCE.evidencePending(at6), true);

  // Throws on everything.
  const proxy = new Proxy({}, { get: boom, has: boom, ownKeys: boom, getOwnPropertyDescriptor: boom });
  for (const [name, fn] of Object.entries(RELEVANCE)) {
    assert.equal(typeof fn(proxy), "boolean", name);
  }
  assert.equal(RELEVANCE.evidencePending(proxy), false);
});

// --- Quest_Engine: fileOpenedAfterSolve (R15.9, R15.10) ---

const FILE_CASES = [
  { fileId: "Private/", own: "private-unlocked", follower: "door-log", level: 4 },
  { fileId: "door_log.csv", own: "door-log-unlocked", follower: "trace-exe", level: 5 },
  { fileId: "trace.exe", own: "trace-unlocked", follower: "send-evidence", level: 6 },
];

for (const { fileId, own, follower, level } of FILE_CASES) {
  test(`fileOpenedAfterSolve("${fileId}") offers only ${own} and its follower when relevant`, () => {
    for (let l = 0; l <= 6; l += 1) {
      for (const ending of ENDINGS) {
        const p = atLevel(l, ending);
        const s = reduce(createQuestState(), { type: "fileOpenedAfterSolve", fileId }, ctx(p));
        const followerOn = l === level && !(follower === "send-evidence" && ending === "A");
        const expected = followerOn ? [own, follower] : [own];
        assert.deepEqual(s.queue, expected, `level ${l}, ending ${JSON.stringify(ending)}`);
      }
    }
  });
}

test("fileOpenedAfterSolve for send_evidence.exe queues nothing", () => {
  const s = reduce(createQuestState(), { type: "fileOpenedAfterSolve", fileId: "send_evidence.exe" }, ctx(atLevel(6)));
  assert.deepEqual(s.queue, []);
});

// --- Quest_Engine: countdownEnded (R15.8) ---

test("countdownEnded offers only countdown-ended, and only at level 5", () => {
  for (let l = 0; l <= 6; l += 1) {
    for (const ending of ENDINGS) {
      const s = reduce(createQuestState(), { type: "countdownEnded" }, ctx(atLevel(l, ending)));
      assert.deepEqual(s.queue, l === 5 ? ["countdown-ended"] : [], `level ${l}`);
    }
  }
});

test("other events do not offer countdown-ended", () => {
  const events = [
    { type: "desktopShown" },
    { type: "appOpened", appId: "explorer" },
    { type: "diaryOpenedAfterSolve" },
    { type: "fileOpenedAfterSolve", fileId: "door_log.csv" },
    { type: "fileOpenedAfterSolve", fileId: "trace.exe" },
  ];
  for (const event of events) {
    const s = reduce(createQuestState(), event, ctx(atLevel(5)));
    assert.ok(!s.queue.includes("countdown-ended"), JSON.stringify(event));
  }
});

// --- Quest_Engine: desktopShown catch-up (R15.10, R15.11) ---

const CATCH_UP = {
  0: ["find-diary"],
  1: ["messages-db"],
  2: ["contacts-zip"],
  3: ["private-folder"],
  4: ["door-log"],
  5: ["trace-exe"],
  6: ["send-evidence"],
};

for (let level = 0; level <= 6; level += 1) {
  test(`desktopShown at level ${level} queues the one relevant chapter quest`, () => {
    for (const ending of ENDINGS) {
      const s = reduce(createQuestState(), { type: "desktopShown" }, ctx(atLevel(level, ending)));
      const expected = level === 6 && ending === "A" ? [] : CATCH_UP[level];
      assert.deepEqual(s.queue, expected, `ending ${JSON.stringify(ending)}`);
    }
  });
}

test("desktopShown after a reload with earlier ids shown queues the same quest", () => {
  const shownIds = CATALOG_ORDER.slice(0, CATALOG_ORDER.indexOf("trace-unlocked") + 1)
    .filter((id) => !["door-log", "trace-exe", "send-evidence"].includes(id));
  for (const level of [4, 5, 6]) {
    const s = reduce(createQuestState({ shownIds }), { type: "desktopShown" }, ctx(atLevel(level)));
    assert.deepEqual(s.queue, CATCH_UP[level], `level ${level}`);
  }
});

test("ids already in shownIds are not queued", () => {
  const cases = [
    { shown: ["private-unlocked", "door-log"], event: { type: "fileOpenedAfterSolve", fileId: "Private/" }, level: 4 },
    { shown: ["door-log-unlocked", "trace-exe"], event: { type: "fileOpenedAfterSolve", fileId: "door_log.csv" }, level: 5 },
    { shown: ["trace-unlocked", "send-evidence"], event: { type: "fileOpenedAfterSolve", fileId: "trace.exe" }, level: 6 },
    { shown: ["countdown-ended"], event: { type: "countdownEnded" }, level: 5 },
    { shown: ["door-log"], event: { type: "desktopShown" }, level: 4 },
    { shown: ["trace-exe"], event: { type: "desktopShown" }, level: 5 },
    { shown: ["send-evidence"], event: { type: "desktopShown" }, level: 6 },
  ];
  for (const { shown, event, level } of cases) {
    const s = reduce(createQuestState({ shownIds: shown }), event, ctx(atLevel(level)));
    assert.deepEqual(s.queue, [], `${JSON.stringify(event)} at level ${level}`);
  }
});

// --- reminders, shown ids, visible text (R15.12, R15.14, R15.15) ---

test("no reminder entry points at a new quest id", () => {
  for (const def of QUEST_CATALOG) {
    if (def.kind === "reminder") assert.ok(!NEW_IDS.includes(def.questId), def.id);
  }
});

test("normalizeShownIds keeps the new ids", () => {
  assert.deepEqual(normalizeShownIds([...NEW_IDS]), NEW_IDS);
  assert.deepEqual(normalizeShownIds(["nope", ...NEW_IDS, "door-log", 42]), NEW_IDS);
});

test("new and changed visible strings have no HTML, links, brand, gore or threat words", () => {
  for (const { id } of [CHANGED, ...NEW_DEFS]) {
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
