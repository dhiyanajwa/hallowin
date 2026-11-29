import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CHAPTER3_CONTACT_NAMES,
  CHAPTER3_PUZZLE,
  CONTACT_CARDS,
} from "../src/chapters/chapter3.js";
import { validatePuzzleDefinition, checkOutput } from "../src/game/puzzle.js";

test("chapter 3 definition is valid", () => {
  assert.deepEqual(validatePuzzleDefinition(CHAPTER3_PUZZLE), []);
});

test("chapter 3 has the right id, fileId, and hintKey", () => {
  assert.equal(CHAPTER3_PUZZLE.id, "chapter3");
  assert.equal(CHAPTER3_PUZZLE.fileId, "contacts.zip");
  assert.equal(CHAPTER3_PUZZLE.hintKey, "chapter3HintLevel");
});

test("chapter 3 lesson lines are exact and join with one space", () => {
  assert.deepEqual(CHAPTER3_PUZZLE.lesson, [
    "A list holds items in order.",
    "Counting starts at 0, so the third item is [2].",
  ]);
  assert.equal(
    CHAPTER3_PUZZLE.lesson.join(" "),
    "A list holds items in order. Counting starts at 0, so the third item is [2].",
  );
});

test("chapter 3 starter code is the exact three-line script", () => {
  assert.equal(
    CHAPTER3_PUZZLE.starterCode,
    'contacts = ["Iris Navarro", "Tomas Reyes", "Daniel Corvin", "Mira Hale"]\n' +
      "# The third contact never replied.\n" +
      "print(contacts[___])",
  );
});

test("chapter 3 starter list literal matches CHAPTER3_CONTACT_NAMES", () => {
  const firstLine = CHAPTER3_PUZZLE.starterCode.split("\n")[0];
  const literal = firstLine.slice(firstLine.indexOf("[") + 1, firstLine.lastIndexOf("]"));
  assert.equal(literal, CHAPTER3_CONTACT_NAMES.map((n) => `"${n}"`).join(", "));
});

test("chapter 3 has 3 hints in order, ending with the answer", () => {
  assert.deepEqual(CHAPTER3_PUZZLE.hints, [
    "Lists start counting at 0.",
    "The third item has index 2.",
    "print(contacts[2])",
  ]);
});

test("chapter 3 prompt, success text, and wrong text are exact", () => {
  assert.equal(
    CHAPTER3_PUZZLE.prompt,
    "One of Mira's contacts never replied. Fill in the blank so the script prints that contact's name.",
  );
  assert.equal(CHAPTER3_PUZZLE.successText, "Access granted. contacts.zip is open.");
  assert.equal(
    CHAPTER3_PUZZLE.wrongText,
    "That is not the contact who never replied. contacts.zip stays locked.",
  );
});

test("chapter 3 expected output is the third contact and is accepted", () => {
  assert.equal(CHAPTER3_PUZZLE.expectedOutput, "Daniel Corvin");
  assert.equal(CHAPTER3_PUZZLE.expectedOutput, CHAPTER3_CONTACT_NAMES[2]);
  const want = CHAPTER3_PUZZLE.expectedOutput;
  assert.equal(checkOutput(want, want).correct, true);
  assert.equal(checkOutput(want + "\n", want).correct, true);
});

test("contact cards are in order with exact texts and a blank card", () => {
  assert.deepEqual(CONTACT_CARDS, [
    { name: "Iris Navarro", detail: "QA Lead" },
    { name: "Tomas Reyes", detail: "Sound Designer" },
    { name: "Daniel Corvin", detail: "never replied" },
    { name: "", detail: "Developer" },
  ]);
  assert.deepEqual(CONTACT_CARDS.at(-1), { name: "", detail: "Developer" });
});

test("contact cards and the names list are frozen", () => {
  assert.ok(Object.isFrozen(CONTACT_CARDS));
  for (const card of CONTACT_CARDS) assert.ok(Object.isFrozen(card));
  assert.ok(Object.isFrozen(CHAPTER3_CONTACT_NAMES));
});
