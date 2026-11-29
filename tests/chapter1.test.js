import { test } from "node:test";
import assert from "node:assert/strict";
import { CHAPTER1_PUZZLE, DIARY_LINES } from "../src/chapters/chapter1.js";
import { validatePuzzleDefinition, checkOutput } from "../src/game/puzzle.js";

test("chapter 1 definition is valid", () => {
  assert.deepEqual(validatePuzzleDefinition(CHAPTER1_PUZZLE), []);
});

test("chapter 1 starter code has a blank inside print", () => {
  assert.equal(
    CHAPTER1_PUZZLE.starterCode,
    'message = "I think someone is following me"\nprint(___)',
  );
});

test("chapter 1 has 3 hints in order, ending with the answer", () => {
  const { hints } = CHAPTER1_PUZZLE;
  assert.equal(hints.length, 3);
  assert.match(hints[0], /variable/i);
  assert.match(hints[1], /___/);
  assert.equal(hints[2], "print(message)");
});

test("chapter 1 expected output matches the solved program's stdout", () => {
  assert.equal(checkOutput("I think someone is following me\n", CHAPTER1_PUZZLE.expectedOutput).correct, true);
});

test("chapter 1 lesson has 2 to 3 lines", () => {
  assert.ok(CHAPTER1_PUZZLE.lesson.length >= 2 && CHAPTER1_PUZZLE.lesson.length <= 3);
});

test("diary has 6 to 8 lines with required mentions", () => {
  assert.ok(DIARY_LINES.length >= 6 && DIARY_LINES.length <= 8);
  const text = DIARY_LINES.join("\n");
  assert.match(text, /n_corvin/);
  assert.match(text, /messages\.db/);
  assert.match(text, /inside the computer/i);
});

test("diary ends with the team page clue after the original lines", () => {
  assert.equal(DIARY_LINES.length, 8);
  assert.equal(DIARY_LINES.at(-1), "They took my name off our team page. If you need proof I existed, it's still there: /vellum-labs/team");
  assert.match(DIARY_LINES.at(-2), /^Next, open messages\.db\./);
});
test("diary and chapter text contain no gore words", () => {
  const deny = /\b(blood|bloody|gore|corpse|dead body|murder|stab|mutilat\w*|dismember\w*|guts|severed)\b/i;
  const all = [...DIARY_LINES, ...CHAPTER1_PUZZLE.lesson, ...CHAPTER1_PUZZLE.hints, CHAPTER1_PUZZLE.prompt, CHAPTER1_PUZZLE.successText, CHAPTER1_PUZZLE.wrongText].join("\n");
  assert.doesNotMatch(all, deny);
});
