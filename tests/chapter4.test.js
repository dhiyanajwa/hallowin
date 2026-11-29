import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CHAPTER4_PUZZLE,
  CHAPTER4_FRAGMENTS,
  DESIGN_FILE_LINES,
} from "../src/chapters/chapter4.js";
import { validatePuzzleDefinition, checkOutput } from "../src/game/puzzle.js";

test("chapter 4 definition is valid", () => {
  assert.deepEqual(validatePuzzleDefinition(CHAPTER4_PUZZLE), []);
});

test("chapter 4 has the exact id, fileId and hintKey", () => {
  assert.equal(CHAPTER4_PUZZLE.id, "chapter4");
  assert.equal(CHAPTER4_PUZZLE.fileId, "Private/");
  assert.equal(CHAPTER4_PUZZLE.hintKey, "chapter4HintLevel");
});

test("chapter 4 has exactly one lesson line", () => {
  assert.deepEqual([...CHAPTER4_PUZZLE.lesson], [
    "A for loop repeats code for each item in a list.",
  ]);
});

test("chapter 4 starter code is the exact five lines", () => {
  assert.equal(
    CHAPTER4_PUZZLE.starterCode,
    'fragments = ["designs/", "hallowin", "_draft", ".png"]\n' +
      'path = ""\n' +
      "for part in fragments:\n" +
      "    path = ___\n" +
      "print(path)",
  );
  const lines = CHAPTER4_PUZZLE.starterCode.split("\n");
  assert.equal(lines.length, 5);
  // Fourth line starts with exactly four spaces.
  assert.match(lines[3], /^ {4}\S/);
});

test("chapter 4 has 3 hints in order, ending with the answer", () => {
  assert.deepEqual([...CHAPTER4_PUZZLE.hints], [
    "Each loop adds one fragment to path.",
    "Join path and part with +.",
    "path = path + part",
  ]);
});

test("chapter 4 has the exact prompt, success text and wrong text", () => {
  assert.equal(
    CHAPTER4_PUZZLE.prompt,
    "Mira split a file path into pieces. Fill in the blank so the loop joins the pieces and prints the path.",
  );
  assert.equal(CHAPTER4_PUZZLE.successText, "Access granted. Private/ is open.");
  assert.equal(
    CHAPTER4_PUZZLE.wrongText,
    "That is not the right path. Private/ stays locked.",
  );
});

test("chapter 4 expected output is the fragments joined", () => {
  assert.equal(CHAPTER4_PUZZLE.expectedOutput, CHAPTER4_FRAGMENTS.join(""));
  assert.equal(CHAPTER4_PUZZLE.expectedOutput, "designs/hallowin_draft.png");
  assert.equal(Object.isFrozen(CHAPTER4_FRAGMENTS), true);
});

test("the fragment list in the starter code matches CHAPTER4_FRAGMENTS", () => {
  const first = CHAPTER4_PUZZLE.starterCode.split("\n")[0];
  const match = /^fragments = (\[.*\])$/.exec(first);
  assert.ok(match, `unexpected first line: ${first}`);
  // A Python list of double-quoted strings is valid JSON.
  assert.deepEqual(JSON.parse(match[1]), [...CHAPTER4_FRAGMENTS]);
});

test("chapter 4 expected output is accepted with and without one trailing newline", () => {
  const joined = CHAPTER4_FRAGMENTS.join("");
  assert.equal(checkOutput(joined, CHAPTER4_PUZZLE.expectedOutput).correct, true);
  assert.equal(checkOutput(joined + "\n", CHAPTER4_PUZZLE.expectedOutput).correct, true);
});

test("chapter 4 rejects other output", () => {
  const wrong = [
    "",
    "\n",
    "designs/hallowin_draft",
    "hallowin_draft.png",
    "designs/hallowin_draft.PNG",
    " designs/hallowin_draft.png",
    "designs/hallowin_draft.png ",
    "designs/hallowin_draft.png\n\n",
    CHAPTER4_FRAGMENTS.join(" "),
    "designs/\nhallowin\n_draft\n.png\n",
    "path + part",
  ];
  for (const stdout of wrong) {
    assert.equal(
      checkOutput(stdout, CHAPTER4_PUZZLE.expectedOutput).correct,
      false,
      JSON.stringify(stdout),
    );
  }
});

test("design file has the exact lines in order", () => {
  assert.deepEqual([...DESIGN_FILE_LINES], [
    "File: hallowin_draft.png",
    "Path: Private/designs/hallowin_draft.png",
    "Author: Mira Hale",
    "Created: June 14, 2025",
    "Note: On September 30, 2025, the Vellum Labs investor pitch credited this design to Daniel Corvin.",
  ]);
});

test("design file lines contain the required facts", () => {
  const all = DESIGN_FILE_LINES.join("\n");
  assert.ok(all.includes("hallowin_draft.png"));
  assert.ok(all.includes("Mira Hale"));
  assert.ok(all.includes("June 14, 2025"));
  const pitchLines = DESIGN_FILE_LINES.filter(
    (line) =>
      line.includes("Vellum Labs investor pitch") &&
      line.includes("Daniel Corvin") &&
      line.includes("September 30, 2025"),
  );
  assert.equal(pitchLines.length, 1);
});

test("design file lines are text only, with no image markup or asset path", () => {
  for (const line of DESIGN_FILE_LINES) {
    assert.equal(typeof line, "string");
    // No image element, URL, data URI, or asset path (R4.2).
    assert.doesNotMatch(line, /<\s*img|src\s*=|url\(|https?:|data:|assets\//i, line);
    // No other image file types; the only .png is the textual file name.
    assert.doesNotMatch(line, /\.(svg|jpe?g|gif|webp|bmp)\b/i, line);
    for (const m of line.matchAll(/[\w/.-]*\.png\b/gi)) {
      assert.match(m[0], /(^|\/)hallowin_draft\.png$/, line);
    }
  }
});

test("design file array is frozen", () => {
  assert.equal(Object.isFrozen(DESIGN_FILE_LINES), true);
});
