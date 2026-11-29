import { test } from "node:test";
import assert from "node:assert/strict";
import {
  QUEST_CATALOG,
  QUEST_IDS,
  getQuest,
  validateQuestDefinition,
} from "../src/game/quests.js";

// Expected catalog, in order. Values come from requirements R2.1 to R2.5
// and the design.md "Data Models" table, not from the source file.
const EXPECTED = [
  {
    id: "find-diary",
    kind: "quest",
    title: "New Quest: Find Mira's diary",
    text: "Open File Explorer and solve the Python problem.",
    trigger: { type: "desktopShown" },
    action: { type: "openApp", appId: "explorer" },
    relevance: "chapter1Incomplete",
  },
  {
    id: "learn-print",
    kind: "learn",
    title: "Learn: print() shows text",
    text: "Fill in the blank to unlock the file.",
    trigger: { type: "appOpened", appId: "explorer" },
    action: { type: "openFile", fileId: "mira_diary.txt" },
    relevance: "chapter1Incomplete",
  },
  {
    id: "diary-unlocked",
    kind: "complete",
    title: "Quest complete: Mira's diary unlocked",
    text: "Read what Mira wrote.",
    trigger: { type: "diaryOpenedAfterSolve" },
    action: { type: "openFile", fileId: "mira_diary.txt" },
  },
  {
    id: "messages-db",
    kind: "quest",
    title: "New Quest: messages.db",
    text: "Read the signature backwards.",
    trigger: { type: "afterNotification", afterId: "diary-unlocked" },
    relevance: "chapter2Pending",
  },
  {
    id: "find-diary-reminder",
    kind: "reminder",
    questId: "find-diary",
    title: "Still looking for Mira's diary?",
    text: "Open File Explorer, then open mira_diary.txt.",
    trigger: { type: "idle" },
    action: { type: "openApp", appId: "explorer" },
    relevance: "chapter1Incomplete",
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
    text: "Coming soon...",
    trigger: { type: "afterNotification", afterId: "contacts-unlocked" },
    relevance: "chapter4Pending",
  },
];

// Microsoft product names that must not appear in visible text (R8.10).
// "File Explorer" is left out on purpose: R2.1 and R2.5 require it in the text.
const BRAND_WORDS = [
  "microsoft", "windows", "outlook", "edge", "cortana", "office",
  "teams", "bing", "xbox", "onedrive", "skype", "copilot", "msn",
];

// Gore and threat words that must not appear in quest text (R2.7).
const DARK_WORDS = [
  "kill", "killed", "murder", "murdered", "blood", "bloody", "dead", "die",
  "death", "gore", "stab", "stabbed", "corpse", "body", "knife", "weapon",
  "gun", "shoot", "strangle", "torture",
];

// Visible strings of every catalog entry.
function visibleStrings() {
  return QUEST_CATALOG.flatMap((def) => [def.title, def.text]);
}

// True when `word` appears as a whole word in `str`, ignoring case.
function hasWord(str, word) {
  return new RegExp(`\\b${word}\\b`, "i").test(str);
}

test("catalog has the expected ids in order", () => {
  assert.deepEqual(QUEST_CATALOG.map((d) => d.id), EXPECTED.map((d) => d.id));
  assert.deepEqual([...QUEST_IDS], EXPECTED.map((d) => d.id));
});

for (const expected of EXPECTED) {
  test(`${expected.id} has the exact kind, title, text, trigger, action and relevance`, () => {
    const def = getQuest(expected.id);
    assert.notEqual(def, null);
    // deepEqual also checks that no extra field (for example an action) is present.
    assert.deepEqual({ ...def }, expected);
  });
}

test("ids are unique", () => {
  assert.equal(new Set(QUEST_CATALOG.map((d) => d.id)).size, QUEST_CATALOG.length);
});

test("every catalog entry passes validateQuestDefinition", () => {
  for (const def of QUEST_CATALOG) {
    assert.deepEqual(validateQuestDefinition(def), [], def.id);
  }
});

test("catalog, ids and every nested object are frozen", () => {
  assert.ok(Object.isFrozen(QUEST_CATALOG));
  assert.ok(Object.isFrozen(QUEST_IDS));
  for (const def of QUEST_CATALOG) {
    assert.ok(Object.isFrozen(def), def.id);
    assert.ok(Object.isFrozen(def.trigger), `${def.id} trigger`);
    if (def.action) assert.ok(Object.isFrozen(def.action), `${def.id} action`);
  }
});

test("assignment to the catalog has no effect", () => {
  const def = getQuest("find-diary");
  // ES modules are strict, so writes to frozen objects throw; ignore that here.
  const attempt = (fn) => { try { fn(); } catch { /* frozen */ } };
  attempt(() => { def.title = "changed"; });
  attempt(() => { def.trigger.type = "idle"; });
  attempt(() => { def.action.appId = "notes"; });
  attempt(() => { QUEST_CATALOG[0] = { id: "x" }; });
  attempt(() => { QUEST_CATALOG.push({ id: "x" }); });
  attempt(() => { QUEST_IDS[0] = "x"; });

  assert.equal(def.title, "New Quest: Find Mira's diary");
  assert.equal(def.trigger.type, "desktopShown");
  assert.equal(def.action.appId, "explorer");
  assert.equal(QUEST_CATALOG[0].id, "find-diary");
  assert.equal(QUEST_CATALOG.length, EXPECTED.length);
  assert.equal(QUEST_IDS[0], "find-diary");
});

test("titles and texts have no HTML or links", () => {
  for (const str of visibleStrings()) {
    assert.ok(!str.includes("<") && !str.includes(">"), str);
    assert.ok(!/https?:\/\/|www\./i.test(str), str);
  }
});

test("visible strings contain no Microsoft product names", () => {
  for (const str of visibleStrings()) {
    for (const word of BRAND_WORDS) {
      assert.ok(!hasWord(str, word), `"${word}" in "${str}"`);
    }
  }
});

test("visible strings contain no gore or threat words", () => {
  for (const str of visibleStrings()) {
    for (const word of DARK_WORDS) {
      assert.ok(!hasWord(str, word), `"${word}" in "${str}"`);
    }
  }
});

test("getQuest returns null for unknown ids", () => {
  assert.equal(getQuest("nope"), null);
  assert.equal(getQuest(undefined), null);
  assert.equal(getQuest(42), null);
});
