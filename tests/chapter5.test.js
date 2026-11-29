import { test } from "node:test";
import assert from "node:assert/strict";
import { CHAPTER5_PUZZLE, CHAPTER5_ENTRY, DOOR_LOG_LINES } from "../src/chapters/chapter5.js";
import { validatePuzzleDefinition, checkOutput } from "../src/game/puzzle.js";

// Gore and threat words, same list as tests/quests.test.js (R6.4).
const DARK_WORDS = [
  "kill", "killed", "murder", "murdered", "blood", "bloody", "dead", "die",
  "death", "gore", "stab", "stabbed", "corpse", "body", "knife", "weapon",
  "gun", "shoot", "strangle", "torture",
];

// True when `word` appears as a whole word in `str`, ignoring case.
function hasWord(str, word) {
  return new RegExp(`\\b${word}\\b`, "i").test(str);
}

// Known stdout of the correct program, computed from the starter data.
function knownOutput() {
  return CHAPTER5_ENTRY === "unknown" ? "ALERT" : "ok";
}

test("chapter 5 definition is valid", () => {
  assert.deepEqual(validatePuzzleDefinition(CHAPTER5_PUZZLE), []);
});

test("chapter 5 has the exact id, fileId and hintKey", () => {
  assert.equal(CHAPTER5_PUZZLE.id, "chapter5");
  assert.equal(CHAPTER5_PUZZLE.fileId, "door_log.csv");
  assert.equal(CHAPTER5_PUZZLE.hintKey, "chapter5HintLevel");
});

test("chapter 5 lesson has the exact lines and one-space join", () => {
  assert.deepEqual([...CHAPTER5_PUZZLE.lesson], [
    "if runs code only when something is true.",
    "== checks if two things are equal.",
  ]);
  assert.equal(
    CHAPTER5_PUZZLE.lesson.join(" "),
    "if runs code only when something is true. == checks if two things are equal.",
  );
});

test("chapter 5 starter code is the exact five lines with four-space indents", () => {
  assert.equal(
    CHAPTER5_PUZZLE.starterCode,
    'entry = "unknown"\nif entry == ___:\n    print("ALERT")\nelse:\n    print("ok")',
  );
  const lines = CHAPTER5_PUZZLE.starterCode.split("\n");
  assert.equal(lines.length, 5);
  assert.match(lines[2], /^ {4}\S/);
  assert.match(lines[4], /^ {4}\S/);
});

test("chapter 5 has 3 hints in order, ending with the answer", () => {
  assert.deepEqual([...CHAPTER5_PUZZLE.hints], [
    "Compare entry with the word in the log.",
    "Text needs quotes.",
    'if entry == "unknown":',
  ]);
});

test("chapter 5 has the exact prompt, success text and wrong text", () => {
  assert.equal(
    CHAPTER5_PUZZLE.prompt,
    "The door log marks one entry as unknown. Fill in the blank so the script prints ALERT.",
  );
  assert.equal(CHAPTER5_PUZZLE.successText, "Access granted. door_log.csv is open.");
  assert.equal(CHAPTER5_PUZZLE.wrongText, "No alert. door_log.csv stays locked.");
});

test("chapter 5 expected output is the ALERT branch for the unknown entry", () => {
  assert.equal(CHAPTER5_ENTRY, "unknown");
  assert.equal(CHAPTER5_PUZZLE.expectedOutput, knownOutput());
  assert.equal(CHAPTER5_PUZZLE.expectedOutput, "ALERT");
});

test("chapter 5 expected output is accepted with and without one trailing newline", () => {
  const out = knownOutput();
  assert.equal(checkOutput(out, CHAPTER5_PUZZLE.expectedOutput).correct, true);
  assert.equal(checkOutput(out + "\n", CHAPTER5_PUZZLE.expectedOutput).correct, true);
});

test("chapter 5 rejects the ok branch", () => {
  assert.equal(checkOutput("ok", CHAPTER5_PUZZLE.expectedOutput).correct, false);
  assert.equal(checkOutput("ok\n", CHAPTER5_PUZZLE.expectedOutput).correct, false);
});

test("door log has the exact lines in order", () => {
  assert.deepEqual([...DOOR_LOG_LINES], [
    "October 31, 2025",
    "10:02 PM  front door locked",
    "10:40 PM  living room motion",
    "11:15 PM  living room lights off",
    "11:47 PM  front door unknown entry",
    "11:48 PM  hallway motion",
    "11:49 PM  bedroom window sensor opened",
    "11:50 PM  no more events",
  ]);
});

test("front door line comes before the bedroom window line", () => {
  const door = DOOR_LOG_LINES.indexOf("11:47 PM  front door unknown entry");
  const window = DOOR_LOG_LINES.indexOf("11:49 PM  bedroom window sensor opened");
  assert.ok(door >= 0, "front door line missing");
  assert.ok(window >= 0, "bedroom window line missing");
  assert.ok(door < window);
});

test("every time line has two spaces between the time and the event", () => {
  // The first line is the date heading; the rest are time lines.
  for (const line of DOOR_LOG_LINES.slice(1)) {
    assert.match(line, /^\d{1,2}:\d{2} PM  \S/);
  }
});

test("door log contains no gore or threat words", () => {
  for (const line of DOOR_LOG_LINES) {
    for (const word of DARK_WORDS) {
      assert.ok(!hasWord(line, word), `"${word}" in "${line}"`);
    }
  }
});

test("door log array is frozen", () => {
  assert.equal(Object.isFrozen(DOOR_LOG_LINES), true);
});
