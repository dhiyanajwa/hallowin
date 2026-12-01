// Feature: hallowin-inner-thoughts, content rules for the thoughts and the
// story texts: no puzzle answers, no brand, gore, or threat words, no key
// names, no "F12" or "console" in player-visible text, and safe triggers.
// **Validates: Requirements 11.3, 11.4, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 15.2**
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { THOUGHT_CATALOG, THOUGHTS_EMPTY_TEXT, getThought } from "../src/game/thoughts.js";
import { CHAPTER1_PUZZLE, DIARY_LINES } from "../src/chapters/chapter1.js";
import { CHAPTER2_PUZZLE, MESSAGE_LINES } from "../src/chapters/chapter2.js";
import { CHAPTER3_PUZZLE, CONTACT_CARDS } from "../src/chapters/chapter3.js";
import { CHAPTER4_PUZZLE, DESIGN_FILE_LINES } from "../src/chapters/chapter4.js";
import { CHAPTER5_PUZZLE, DOOR_LOG_LINES } from "../src/chapters/chapter5.js";
import { CHAPTER6_PUZZLE, buildTraceLines } from "../src/chapters/chapter6.js";
import { NOTE_LINES, NOTE_TITLE, NOTE_BUTTON_LABEL } from "../src/apps/notes.js";
import { CONSOLE_LINES } from "../src/game/devConsole.js";
import { QUEST_CATALOG } from "../src/game/quests.js";
import { FILES, LATE_FILES, THOUGHTS_FILE, prerequisiteLine } from "../src/game/files.js";
import * as atmosphere from "../src/os/atmosphere.js";
import * as ending from "../src/game/ending.js";
import { GAME_TITLE } from "../src/os/boot.js";
import { MOVE_MODE_TEXT } from "../src/os/windowManager.js";
import { MIRA_CARD, DANIEL_RESTORED_ROLE } from "../src/game/teamRestore.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

// Puzzles in chapter order. Index + 1 is the chapter number.
const PUZZLES = [CHAPTER1_PUZZLE, CHAPTER2_PUZZLE, CHAPTER3_PUZZLE, CHAPTER4_PUZZLE, CHAPTER5_PUZZLE, CHAPTER6_PUZZLE];

// Brand_Words: the list of tests/quests.test.js plus "notepad" (Glossary).
const BRAND_WORDS = [
  "microsoft", "windows", "outlook", "edge", "cortana", "office",
  "teams", "bing", "xbox", "onedrive", "skype", "copilot", "msn", "notepad",
];
// Dark_Words: DARK_WORDS of tests/quests.test.js (Glossary).
const DARK_WORDS = [
  "kill", "killed", "murder", "murdered", "blood", "bloody", "dead", "die",
  "death", "gore", "stab", "stabbed", "corpse", "body", "knife", "weapon",
  "gun", "shoot", "strangle", "torture",
];
// Thought_Threat_Words: THREAT_WORDS of tests/quests.chapters.test.js without "watching".
const THOUGHT_THREAT_WORDS = ["threat", "hurt", "revenge", "punish", "warn", "hunt"];

// Key names (R11.3). Function keys match in any case; named keys match as written.
const FUNCTION_KEYS = Array.from({ length: 12 }, (_, i) => `F${i + 1}`);
const NAMED_KEYS = [
  "Shift", "Ctrl", "Control", "Alt", "Option", "Cmd", "Command", "Meta",
  "Enter", "Return", "Escape", "Esc", "Tab", "Space",
];

// Thought_Triggers that fire only after a reward opened or the Desktop was shown (R13.3).
// File_Event ids are the reward files of the Chapter 2 to 6 puzzles.
const REWARD_FILE_IDS = PUZZLES.slice(1).map((p) => p.fileId);

// True when `word` appears as a whole word in `str`, ignoring case.
function hasWord(str, word) {
  return new RegExp(`\\b${word}\\b`, "i").test(str);
}

// Name of the first key named in `str`, or null.
function keyNameIn(str) {
  for (const key of FUNCTION_KEYS) {
    if (new RegExp(`\\b${key}\\b`, "i").test(str)) return key;
  }
  for (const key of NAMED_KEYS) {
    if (new RegExp(`\\b${key}\\b`).test(str)) return key;
    // A lowercase key name next to "key", "press", or "+" still names a key.
    const lower = key.toLowerCase();
    const context = new RegExp(`\\bpress\\s+${lower}\\b|\\b${lower}\\s+keys?\\b|\\b${lower}\\s*\\+|\\+\\s*${lower}\\b`, "i");
    if (context.test(str)) return key;
  }
  return null;
}

// Thought texts, the Thoughts_Window empty text, and the Thought_Bubble text.
function thoughtTexts() {
  return [...THOUGHT_CATALOG.map((t) => t.text), THOUGHTS_EMPTY_TEXT];
}

// Story_Texts (Glossary). The Thought_Bubble shows only the Thought text.
function storyTexts() {
  return [...thoughtTexts(), ...DIARY_LINES, ...NOTE_LINES, ...CONSOLE_LINES];
}

// Every string field of a Puzzle_Definition the player can see.
function puzzleStrings(p) {
  return [...p.lesson, p.prompt, p.starterCode, ...p.hints, p.expectedOutput, p.successText, p.wrongText];
}

// String-valued exports of a module namespace.
function stringExports(ns) {
  return Object.values(ns).filter((v) => typeof v === "string");
}

// Drops block comments and whole-line // comments.
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !/^\s*\/\//.test(line))
    .join("\n");
}

// Visible text of an HTML page: text between tags, comment text (seen in the
// page source), and alt and title attributes.
function htmlVisibleText(html) {
  const body = html.replace(/<script[\s\S]*?<\/script>/gi, " ");
  const comments = [...body.matchAll(/<!--([\s\S]*?)-->/g)].map((m) => m[1]);
  const attrs = [...body.matchAll(/\b(?:alt|title|aria-label)\s*=\s*"([^"]*)"/gi)].map((m) => m[1]);
  const text = body.replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]*>/g, " ");
  return [text, ...comments, ...attrs];
}

// String literals of a JavaScript source, comments removed.
function stringLiterals(src) {
  const code = stripComments(src);
  return [...code.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)]
    .map((m) => m[1] ?? m[2] ?? m[3]);
}

// Player_Visible_Text that these tests can reach (R11.4).
function playerVisibleText() {
  const files = [...FILES, ...LATE_FILES, THOUGHTS_FILE];
  const traceLines = [
    ...buildTraceLines(new Date(2026, 0, 15, 0, 7)),
    ...buildTraceLines(new Date(2025, 2, 2, 14, 5)),
    ...buildTraceLines(new Date(NaN)),
  ];
  return [
    ...storyTexts(),
    ...QUEST_CATALOG.flatMap((def) => [def.title, def.text]),
    ...PUZZLES.flatMap(puzzleStrings),
    ...MESSAGE_LINES,
    ...CONTACT_CARDS.flatMap((c) => [c.name, c.detail]),
    ...DESIGN_FILE_LINES,
    ...DOOR_LOG_LINES,
    ...traceLines,
    ...stringExports(atmosphere),
    "Sign-in notice",
    ...stringExports(ending),
    ...ending.creditsLines(GAME_TITLE),
    "Try again",
    GAME_TITLE,
    NOTE_TITLE,
    NOTE_BUTTON_LABEL,
    ...files.map((f) => f.name),
    ...files.map((f) => prerequisiteLine(f.id)).filter((line) => line !== null),
    MOVE_MODE_TEXT,
    ...htmlVisibleText(read("vellum-labs/team.html")),
    ...stringLiterals(read("vellum-labs/team.js")),
    ...Object.values(MIRA_CARD),
    DANIEL_RESTORED_ROLE,
  ];
}

// --- Puzzle answers (R13.1, R13.2) ---

test("puzzle list is CHAPTER1_PUZZLE to CHAPTER6_PUZZLE in chapter order", () => {
  assert.deepEqual(PUZZLES.map((p) => p.id), ["chapter1", "chapter2", "chapter3", "chapter4", "chapter5", "chapter6"]);
  for (const p of PUZZLES) {
    assert.equal(typeof p.hints.at(-1), "string", p.id);
    assert.equal(typeof p.expectedOutput, "string", p.id);
  }
});

test("no Thought text contains an Answer_Code, ignoring case", () => {
  for (const thought of THOUGHT_CATALOG) {
    const text = thought.text.toLowerCase();
    for (const p of PUZZLES) {
      const code = p.hints.at(-1).toLowerCase();
      assert.ok(!text.includes(code), `${thought.id} contains the ${p.id} answer code "${p.hints.at(-1)}"`);
    }
  }
});

test("no Thought text contains the Answer_Text of a later puzzle, ignoring case", () => {
  for (const thought of THOUGHT_CATALOG) {
    const text = thought.text.toLowerCase();
    PUZZLES.forEach((p, i) => {
      const chapter = i + 1;
      if (chapter <= thought.level) return;
      const answer = p.expectedOutput.toLowerCase();
      assert.ok(!text.includes(answer), `${thought.id} (level ${thought.level}) contains the ${p.id} answer "${p.expectedOutput}"`);
    });
  }
});

// --- Brand, gore, and threat words (R13.4, R13.5, R13.6) ---

test("Story_Texts contain no Brand_Words as whole words", () => {
  for (const str of storyTexts()) {
    assert.equal(typeof str, "string");
    for (const word of BRAND_WORDS) {
      assert.ok(!hasWord(str, word), `"${word}" in "${str}"`);
    }
  }
});

test("Thought texts and the empty text contain no Dark_Words or Thought_Threat_Words", () => {
  for (const str of thoughtTexts()) {
    for (const word of [...DARK_WORDS, ...THOUGHT_THREAT_WORDS]) {
      assert.ok(!hasWord(str, word), `"${word}" in "${str}"`);
    }
  }
});

// --- Key names (R11.3) ---

test("the key name check finds key names and ignores plain words", () => {
  assert.equal(keyNameIn("Press F12 to look."), "F12");
  assert.equal(keyNameIn("try f5"), "F5");
  assert.equal(keyNameIn("Hold Shift and click."), "Shift");
  assert.equal(keyNameIn("press enter now"), "Enter");
  assert.equal(keyNameIn("use the tab key"), "Tab");
  assert.equal(keyNameIn("ctrl+c"), "Ctrl");
  assert.equal(keyNameIn("There is space on the shelf. I will return."), null);
  assert.equal(keyNameIn("F13 is not a key here, nor is F120."), null);
});

test("Story_Texts name no keyboard key", () => {
  for (const str of storyTexts()) {
    assert.equal(keyNameIn(str), null, `key name in "${str}"`);
  }
});

// --- F12 and console (R11.4) ---

test('Player_Visible_Text contains no "F12" and no "console" in any letter case', () => {
  const strings = playerVisibleText();
  // The team page and every module contributed something.
  assert.ok(strings.length > 100, `only ${strings.length} strings`);
  for (const str of strings) {
    assert.equal(typeof str, "string");
    assert.doesNotMatch(str, /f12/i, `"F12" in "${str}"`);
    assert.doesNotMatch(str, /console/i, `"console" in "${str}"`);
  }
});

test("the team page text extraction sees the heading, the comments, and the alt text", () => {
  const joined = htmlVisibleText(read("vellum-labs/team.html")).join("\n");
  assert.ok(joined.includes("Our team"));
  assert.ok(joined.includes("she still exists."));
  assert.ok(joined.includes("Daniel Corvin"));
  assert.ok(!joined.includes("<"), "no markup left");
});

// --- Triggers (R13.3) ---

// True for a Thought_Trigger that fires only after a reward opened or the Desktop was shown,
// or for the Fourth_Wall triggers cameBack and ghostCursorOpened.
function isSafeTrigger(trigger) {
  if (!trigger) return false;
  if (trigger.type === "desktopShown" || trigger.type === "diaryOpenedAfterSolve") return true;
  if (trigger.type === "cameBack" || trigger.type === "ghostCursorOpened") return true;
  return trigger.type === "fileOpenedAfterSolve" && REWARD_FILE_IDS.includes(trigger.fileId);
}

test("reward file ids are the Chapter 2 to 6 reward files", () => {
  assert.deepEqual(REWARD_FILE_IDS, ["messages.db", "contacts.zip", "Private/", "door_log.csv", "trace.exe"]);
  assert.equal(CHAPTER1_PUZZLE.fileId, "mira_diary.txt");
});

test("every Trigger_Thought and every Follower's Leader uses a safe trigger", () => {
  for (const thought of THOUGHT_CATALOG) {
    if (thought.trigger !== undefined) {
      assert.ok(isSafeTrigger(thought.trigger), `${thought.id} trigger ${JSON.stringify(thought.trigger)}`);
      continue;
    }
    const leader = getThought(thought.after);
    assert.notEqual(leader, null, `${thought.id} Leader ${thought.after}`);
    assert.ok(isSafeTrigger(leader.trigger), `${thought.id} Leader ${leader.id} trigger ${JSON.stringify(leader.trigger)}`);
  }
});

test("a file trigger's reward belongs to the puzzle of the Thought's level", () => {
  for (const thought of THOUGHT_CATALOG) {
    if (thought.trigger?.type !== "fileOpenedAfterSolve") continue;
    const chapter = PUZZLES.findIndex((p) => p.fileId === thought.trigger.fileId) + 1;
    assert.equal(chapter, thought.level, thought.id);
  }
});
