import { test } from "node:test";
import assert from "node:assert/strict";
import { CHAPTER2_PUZZLE, CHAPTER2_SIGNATURE, MESSAGE_LINES } from "../src/chapters/chapter2.js";
import { validatePuzzleDefinition, checkOutput } from "../src/game/puzzle.js";

// Gore and threat words, same list as tests/quests.test.js (R4.6).
const DARK_WORDS = [
  "kill", "killed", "murder", "murdered", "blood", "bloody", "dead", "die",
  "death", "gore", "stab", "stabbed", "corpse", "body", "knife", "weapon",
  "gun", "shoot", "strangle", "torture",
];

// True when `word` appears as a whole word in `str`, ignoring case.
function hasWord(str, word) {
  return new RegExp(`\\b${word}\\b`, "i").test(str);
}

test("chapter 2 definition is valid", () => {
  assert.deepEqual(validatePuzzleDefinition(CHAPTER2_PUZZLE), []);
});

test("chapter 2 has the exact id, fileId and hintKey", () => {
  assert.equal(CHAPTER2_PUZZLE.id, "chapter2");
  assert.equal(CHAPTER2_PUZZLE.fileId, "messages.db");
  assert.equal(CHAPTER2_PUZZLE.hintKey, "chapter2HintLevel");
});

test("chapter 2 lesson has the exact lines and one-space join", () => {
  assert.deepEqual([...CHAPTER2_PUZZLE.lesson], [
    "Text is a sequence of characters.",
    "text[::-1] reads it backwards.",
  ]);
  assert.equal(
    CHAPTER2_PUZZLE.lesson.join(" "),
    "Text is a sequence of characters. text[::-1] reads it backwards.",
  );
});

test("chapter 2 starter code is the signature and a blank inside print", () => {
  assert.equal(CHAPTER2_PUZZLE.starterCode, 'signature = "nivroc_n"\nprint(___)');
});

test("chapter 2 has 3 hints in order, ending with the answer", () => {
  assert.deepEqual([...CHAPTER2_PUZZLE.hints], [
    "Try reading the signature backwards.",
    "Slicing with a step of -1 reverses text.",
    "print(signature[::-1])",
  ]);
});

test("chapter 2 has the exact prompt, success text and wrong text", () => {
  assert.equal(
    CHAPTER2_PUZZLE.prompt,
    "The messages are signed with a name written backwards. Fill in the blank so the script prints the real name.",
  );
  assert.equal(CHAPTER2_PUZZLE.successText, "Access granted. messages.db is open.");
  assert.equal(CHAPTER2_PUZZLE.wrongText, "That is not the real name. messages.db stays locked.");
});

test("chapter 2 expected output is the signature reversed", () => {
  const reversed = [...CHAPTER2_SIGNATURE].reverse().join("");
  assert.equal(CHAPTER2_SIGNATURE, "nivroc_n");
  assert.equal(CHAPTER2_PUZZLE.expectedOutput, reversed);
  assert.equal(CHAPTER2_PUZZLE.expectedOutput, "n_corvin");
});

test("chapter 2 expected output is accepted with and without one trailing newline", () => {
  const reversed = [...CHAPTER2_SIGNATURE].reverse().join("");
  assert.equal(checkOutput(reversed, CHAPTER2_PUZZLE.expectedOutput).correct, true);
  assert.equal(checkOutput(reversed + "\n", CHAPTER2_PUZZLE.expectedOutput).correct, true);
});

test("messages has 6 lines (inside 5 to 7) with the exact text", () => {
  assert.equal(MESSAGE_LINES.length, 6);
  assert.ok(MESSAGE_LINES.length >= 5 && MESSAGE_LINES.length <= 7);
  assert.deepEqual([...MESSAGE_LINES], [
    "[00:14] Hi Mira. Working late again? So am I. - nivroc_n",
    "[01:02] I read your commit notes tonight. Very tidy work. - nivroc_n",
    "[01:47] Your desk lamp is still on. You should get some rest. - nivroc_n",
    "[02:30] I would love to see what you found. Only if you want to share. - nivroc_n",
    "[03:05] You moved some files today. I noticed. - nivroc_n",
    "[03:41] No reply again. That's fine. I'm patient too. - nivroc_n",
  ]);
});

test("every message starts with a time from [00:00] to [04:59] and ends with the signature", () => {
  for (const line of MESSAGE_LINES) {
    assert.match(line, /^\[0[0-4]:[0-5]\d\] .+ - nivroc_n$/);
  }
});

test("messages contain no gore or threat words", () => {
  for (const line of MESSAGE_LINES) {
    for (const word of DARK_WORDS) {
      assert.ok(!hasWord(line, word), `"${word}" in "${line}"`);
    }
  }
});

test("messages array is frozen", () => {
  assert.equal(Object.isFrozen(MESSAGE_LINES), true);
});
