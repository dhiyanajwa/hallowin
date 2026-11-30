// Feature: hallowin-python-notes, content rules for the Note_Text of every
// Note: no puzzle Starter_Code, Answer_Code, or Answer_Text, no brand, gore,
// or threat words, no "F12" or "console", no HTML or links, and the narrowed
// tutorial answer rules (the word "open" stays allowed in prose).
// **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.11, 4.12, 4.13, 4.14, 12.2b**
import { test } from "node:test";
import assert from "node:assert/strict";

import { PYTHON_NOTES } from "../src/game/pythonNotesCatalog.js";
import { TUTORIAL_INITIAL_CODE, HINT_TEXTS } from "../src/chapters/tutorial.js";
import { checkAnswer } from "../src/game/answerChecker.js";
import { CHAPTER1_PUZZLE } from "../src/chapters/chapter1.js";
import { CHAPTER2_PUZZLE } from "../src/chapters/chapter2.js";
import { CHAPTER3_PUZZLE } from "../src/chapters/chapter3.js";
import { CHAPTER4_PUZZLE } from "../src/chapters/chapter4.js";
import { CHAPTER5_PUZZLE } from "../src/chapters/chapter5.js";
import { CHAPTER6_PUZZLE } from "../src/chapters/chapter6.js";

// Chapter_Puzzles in chapter order (no tutorial).
const CHAPTER_PUZZLES = [CHAPTER1_PUZZLE, CHAPTER2_PUZZLE, CHAPTER3_PUZZLE, CHAPTER4_PUZZLE, CHAPTER5_PUZZLE, CHAPTER6_PUZZLE];

// Starter_Code of every Puzzle_Definition, tutorial first.
const STARTER_CODES = [TUTORIAL_INITIAL_CODE, ...CHAPTER_PUZZLES.map((p) => p.starterCode)];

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
// Threat_Words: THREAT_WORDS of tests/quests.chapters.test.js (Glossary).
const THREAT_WORDS = ["threat", "hurt", "revenge", "punish", "warn", "watching", "hunt"];

// Tutorial_Answer_Code_Pattern (Glossary), case-sensitive.
const TUTORIAL_ANSWER_CODE_PATTERN = /print\s*\(\s*(?:"open"|'open')\s*\)/;

// Note fields that hold Note_Text, and the other known fields.
const TEXT_FIELDS = ["title", "explanation", "exampleCode", "exampleOutput", "tryItLine", "closingLine"];
const OTHER_FIELDS = ["id", "fileName", "unlockChapter"];

// Escapes a string for use inside a RegExp.
function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

// True when `word` appears as a whole word in `str`, ignoring case.
function hasWord(str, word) {
  return new RegExp(`\\b${word}\\b`, "i").test(str);
}

// True when `phrase` appears in `str` with no letter, digit, or "_" right
// before or after it, ignoring case. Works for phrases that start or end
// with punctuation, like "designs/hallowin_draft.png".
function hasPhrase(str, phrase) {
  return new RegExp(`(?<![A-Za-z0-9_])${escapeRegExp(phrase)}(?![A-Za-z0-9_])`, "i").test(str);
}

// True when `str` holds an HTML tag, comment, or character entity.
function hasMarkup(str) {
  return /<\/?[a-z!][^>]*>/i.test(str) || /&(?:[a-z]+|#\d+|#x[0-9a-f]+);/i.test(str);
}

// True when `str` holds a link.
function hasLink(str) {
  return /https?:\/\/|www\./i.test(str);
}

// Every Note_Text string of a Note (Glossary).
function noteStrings(note) {
  return [
    note.title,
    ...note.explanation,
    ...note.exampleCode,
    ...note.exampleOutput,
    note.tryItLine,
    note.closingLine,
  ];
}

// Every Note_Text string, plus the joined example code and the whole note,
// so that multi-line Starter_Code and patterns across lines are seen too.
function scanTargets(note) {
  return [...noteStrings(note), note.exampleCode.join("\n"), noteStrings(note).join("\n")];
}

// Every content rule of R4.1 to R4.3 and R4.6 to R4.9 and R4.12 for one
// string. Returns the broken rules; an empty list means the string is fine.
// No rule here looks at the word "open" on its own (R4.14).
function contentViolations(str) {
  const found = [];
  for (const code of STARTER_CODES) {
    if (str.includes(code)) found.push(`Starter_Code ${JSON.stringify(code)}`);
  }
  for (const p of CHAPTER_PUZZLES) {
    const answerCode = p.hints.at(-1);
    if (str.toLowerCase().includes(answerCode.toLowerCase())) found.push(`${p.id} Answer_Code ${JSON.stringify(answerCode)}`);
    if (hasPhrase(str, p.expectedOutput)) found.push(`${p.id} Answer_Text ${JSON.stringify(p.expectedOutput)}`);
  }
  for (const word of [...BRAND_WORDS, ...DARK_WORDS, ...THREAT_WORDS]) {
    if (hasWord(str, word)) found.push(`word "${word}"`);
  }
  if (/f12/i.test(str)) found.push('"F12"');
  if (/console/i.test(str)) found.push('"console"');
  for (const word of ["debugger", "outerWidth", "outerHeight"]) {
    if (str.includes(word)) found.push(`"${word}"`);
  }
  if (hasMarkup(str)) found.push("HTML markup");
  if (hasLink(str)) found.push("link");
  if (TUTORIAL_ANSWER_CODE_PATTERN.test(str)) found.push("Tutorial_Answer_Code_Pattern");
  return found;
}

// Example_Stdout of a Note: each output line followed by one newline.
function exampleStdout(note) {
  return note.exampleOutput.join("\n") + "\n";
}

// --- Inputs ---

test("the scan covers the seven Notes, every Note_Text field, and all seven puzzles", () => {
  assert.equal(PYTHON_NOTES.length, 7);
  for (const note of PYTHON_NOTES) {
    for (const key of Object.keys(note)) {
      assert.ok(TEXT_FIELDS.includes(key) || OTHER_FIELDS.includes(key), `${note.fileName} has unscanned field ${key}`);
    }
    for (const str of noteStrings(note)) assert.equal(typeof str, "string", note.fileName);
  }
  assert.deepEqual(CHAPTER_PUZZLES.map((p) => p.id), ["chapter1", "chapter2", "chapter3", "chapter4", "chapter5", "chapter6"]);
  for (const code of STARTER_CODES) assert.equal(typeof code, "string");
  for (const p of CHAPTER_PUZZLES) {
    assert.equal(typeof p.hints.at(-1), "string", p.id);
    assert.equal(typeof p.expectedOutput, "string", p.id);
  }
  // The tutorial Answer_Code is the code the pattern exists for.
  assert.equal(HINT_TEXTS[3], 'print("open")');
});

// --- Puzzle content (R4.1 to R4.5) ---

test("no Note_Text contains the Starter_Code of any Puzzle_Definition", () => {
  for (const note of PYTHON_NOTES) {
    for (const str of scanTargets(note)) {
      for (const code of STARTER_CODES) {
        assert.ok(!str.includes(code), `${note.fileName} contains Starter_Code ${JSON.stringify(code)}`);
      }
    }
  }
});

test("no Note_Text contains a Chapter_Puzzle Answer_Code, ignoring case", () => {
  for (const note of PYTHON_NOTES) {
    for (const str of scanTargets(note)) {
      for (const p of CHAPTER_PUZZLES) {
        const code = p.hints.at(-1);
        assert.ok(!str.toLowerCase().includes(code.toLowerCase()), `${note.fileName} contains the ${p.id} Answer_Code "${code}"`);
      }
    }
  }
});

test("the phrase check finds whole phrases only", () => {
  assert.ok(hasPhrase("Path: designs/hallowin_draft.png.", "designs/hallowin_draft.png"));
  assert.ok(hasPhrase("an alert here", "ALERT"));
  assert.ok(!hasPhrase("alerted", "ALERT"));
  assert.ok(!hasPhrase("n_corvin_2", "n_corvin"));
});

test("no Note_Text contains a Chapter_Puzzle Answer_Text as a whole word or phrase, ignoring case", () => {
  for (const note of PYTHON_NOTES) {
    for (const str of scanTargets(note)) {
      for (const p of CHAPTER_PUZZLES) {
        assert.ok(!hasPhrase(str, p.expectedOutput), `${note.fileName} contains the ${p.id} Answer_Text "${p.expectedOutput}"`);
      }
    }
  }
});

test("no example code line equals a Starter_Code line after trimming, except else:", () => {
  const starterLines = new Set(
    STARTER_CODES.flatMap((code) => code.split("\n").map((line) => line.trim())).filter((line) => line !== "" && line !== "else:"),
  );
  for (const note of PYTHON_NOTES) {
    for (const line of note.exampleCode) {
      assert.ok(!starterLines.has(line.trim()), `${note.fileName} example line ${JSON.stringify(line)} is a Starter_Code line`);
    }
  }
});

test("no example code contains the ___ placeholder", () => {
  for (const note of PYTHON_NOTES) {
    for (const line of note.exampleCode) {
      assert.ok(!line.includes("___"), `${note.fileName} example line ${JSON.stringify(line)}`);
    }
  }
});

// --- Words (R4.6 to R4.8, R4.11) ---

test("no Note_Text contains Brand_Words, Dark_Words, or Threat_Words as whole words", () => {
  for (const note of PYTHON_NOTES) {
    for (const str of noteStrings(note)) {
      for (const word of [...BRAND_WORDS, ...DARK_WORDS, ...THREAT_WORDS]) {
        assert.ok(!hasWord(str, word), `"${word}" in ${note.fileName}: "${str}"`);
      }
    }
  }
});

test('no Note_Text contains "F12" or "console" in any letter case', () => {
  for (const note of PYTHON_NOTES) {
    for (const str of scanTargets(note)) {
      assert.doesNotMatch(str, /f12/i, `"F12" in ${note.fileName}`);
      assert.doesNotMatch(str, /console/i, `"console" in ${note.fileName}`);
    }
  }
});

test('no Note_Text contains "debugger", "outerWidth", or "outerHeight"', () => {
  for (const note of PYTHON_NOTES) {
    for (const str of scanTargets(note)) {
      for (const word of ["debugger", "outerWidth", "outerHeight"]) {
        assert.ok(!str.includes(word), `"${word}" in ${note.fileName}`);
      }
    }
  }
});

// --- Markup and links (R4.9) ---

test("the markup and link checks find tags, entities, and links", () => {
  assert.ok(hasMarkup("<b>bold</b>"));
  assert.ok(hasMarkup("<!-- note -->"));
  assert.ok(hasMarkup("a &amp; b"));
  assert.ok(!hasMarkup("if a == b:"));
  assert.ok(hasLink("see https://example.org"));
  assert.ok(hasLink("http://x"));
  assert.ok(hasLink("www.example.org"));
  assert.ok(!hasLink("word[1:4]"));
});

test("no Note_Text contains HTML markup or a link", () => {
  for (const note of PYTHON_NOTES) {
    for (const str of scanTargets(note)) {
      assert.ok(!hasMarkup(str), `HTML markup in ${note.fileName}: ${JSON.stringify(str)}`);
      assert.ok(!hasLink(str), `link in ${note.fileName}: ${JSON.stringify(str)}`);
    }
  }
});

// --- Tutorial answer (R4.12 to R4.14) ---

test("the Tutorial_Answer_Code_Pattern matches the tutorial answer code and its spacing variants", () => {
  for (const str of ['print("open")', "print('open')", 'print( "open" )', 'print ("open")']) {
    assert.ok(TUTORIAL_ANSWER_CODE_PATTERN.test(str), str);
  }
  assert.ok(TUTORIAL_ANSWER_CODE_PATTERN.test(HINT_TEXTS[3]));
});

test("the Tutorial_Answer_Code_Pattern ignores other case, other words, and prose", () => {
  for (const str of ['print("OPEN")', 'print("opened")', "Double click a note to open it."]) {
    assert.ok(!TUTORIAL_ANSWER_CODE_PATTERN.test(str), str);
  }
});

test("no Note_Text matches the Tutorial_Answer_Code_Pattern", () => {
  for (const note of PYTHON_NOTES) {
    for (const str of scanTargets(note)) {
      assert.ok(!TUTORIAL_ANSWER_CODE_PATTERN.test(str), `${note.fileName} gives away the tutorial answer code`);
    }
  }
});

test("checkAnswer rejects every Example_Stdout, with and without its last newline", () => {
  for (const note of PYTHON_NOTES) {
    const stdout = exampleStdout(note);
    assert.deepEqual(checkAnswer(stdout), { correct: false }, `${note.fileName} Example_Stdout`);
    assert.deepEqual(checkAnswer(stdout.slice(0, -1)), { correct: false }, `${note.fileName} Example_Stdout without last newline`);
  }
  // The checker does accept the tutorial answer, so the rejections above mean something.
  assert.deepEqual(checkAnswer("open\n"), { correct: true });
});

test('the content rules allow the word "open" in prose', () => {
  for (const str of ["Double click a note to open it.", "Open the file and read it.", "The door was open."]) {
    assert.deepEqual(contentViolations(str), [], str);
  }
});

test("every Note_Text passes every content rule together", () => {
  for (const note of PYTHON_NOTES) {
    for (const str of scanTargets(note)) {
      assert.deepEqual(contentViolations(str), [], `${note.fileName}: ${JSON.stringify(str)}`);
    }
  }
});
