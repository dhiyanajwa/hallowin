import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CHAPTER6_PUZZLE,
  CHAPTER6_SOURCE,
  TRACE_HEADING,
  TRACE_FINAL_LINE,
  TRACE_FIXED_LOGINS,
  TRACE_FALLBACK,
  buildTraceLines,
} from "../src/chapters/chapter6.js";
import { validatePuzzleDefinition, checkOutput } from "../src/game/puzzle.js";

const HEADING = "Remote login history";
const FINAL = "She is still logging in.";
// The three fixed login lines of R10.2, in order.
const FIXED_LINES = [
  "2025-11-01 02:14  login from mira-laptop",
  "2025-11-04 03:02  login from mira-laptop",
  "2025-11-12 01:37  login from mira-laptop",
];
const LOGIN_LINE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}  login from mira-laptop$/;

// Every line between the heading and the final line names mira-laptop.
function assertLoginLines(lines) {
  for (const line of lines.slice(1, -1)) {
    assert.match(line, LOGIN_LINE);
    assert.ok(line.includes("mira-laptop"));
  }
}

test("chapter 6 definition is valid", () => {
  assert.deepEqual(validatePuzzleDefinition(CHAPTER6_PUZZLE), []);
});

test("chapter 6 has the exact id, fileId and hintKey", () => {
  assert.equal(CHAPTER6_PUZZLE.id, "chapter6");
  assert.equal(CHAPTER6_PUZZLE.fileId, "trace.exe");
  assert.equal(CHAPTER6_PUZZLE.hintKey, "chapter6HintLevel");
});

test("chapter 6 lesson has the exact lines and one-space join", () => {
  assert.deepEqual([...CHAPTER6_PUZZLE.lesson], [
    "A function is a named block of code.",
    "return sends a result back.",
  ]);
  assert.equal(
    CHAPTER6_PUZZLE.lesson.join(" "),
    "A function is a named block of code. return sends a result back.",
  );
});

test("chapter 6 starter code is the exact three lines", () => {
  assert.equal(
    CHAPTER6_PUZZLE.starterCode,
    'def find_source(ip):\n    return "login from " + ___\nprint(find_source("mira-laptop"))',
  );
  const lines = CHAPTER6_PUZZLE.starterCode.split("\n");
  assert.equal(lines.length, 3);
  assert.match(lines[1], /^ {4}\S/);
});

test("chapter 6 has 3 hints in order, ending with the answer", () => {
  assert.deepEqual([...CHAPTER6_PUZZLE.hints], [
    "The function gets the source as ip.",
    "Use the parameter name.",
    'return "login from " + ip',
  ]);
});

test("chapter 6 has the exact prompt, success text and wrong text", () => {
  assert.equal(
    CHAPTER6_PUZZLE.prompt,
    "trace.exe needs a function that names the login source. Fill in the blank so the script prints where the login came from.",
  );
  assert.equal(CHAPTER6_PUZZLE.successText, "Access granted. trace.exe is open.");
  assert.equal(CHAPTER6_PUZZLE.wrongText, "That is not the login source. trace.exe stays locked.");
});

test("chapter 6 expected output is the login line for the source", () => {
  assert.equal(CHAPTER6_SOURCE, "mira-laptop");
  assert.equal(CHAPTER6_PUZZLE.expectedOutput, "login from " + CHAPTER6_SOURCE);
  assert.equal(CHAPTER6_PUZZLE.expectedOutput, "login from mira-laptop");
});

test("chapter 6 expected output is accepted with and without one trailing newline", () => {
  const stdout = "login from " + CHAPTER6_SOURCE;
  assert.equal(checkOutput(stdout, CHAPTER6_PUZZLE.expectedOutput).correct, true);
  assert.equal(checkOutput(stdout + "\n", CHAPTER6_PUZZLE.expectedOutput).correct, true);
});

test("chapter 6 rejects other output", () => {
  for (const stdout of ["login from ip", "login from ___", "mira-laptop", ""]) {
    assert.equal(checkOutput(stdout, CHAPTER6_PUZZLE.expectedOutput).correct, false, stdout);
  }
});

test("trace constants have the exact heading, final line and fixed logins", () => {
  assert.equal(TRACE_HEADING, HEADING);
  assert.equal(TRACE_FINAL_LINE, FINAL);
  assert.deepEqual(TRACE_FIXED_LOGINS.map((l) => ({ ...l })), [
    { date: "2025-11-01", time: "02:14" },
    { date: "2025-11-04", time: "03:02" },
    { date: "2025-11-12", time: "01:37" },
  ]);
  assert.equal(Object.isFrozen(TRACE_FIXED_LOGINS), true);
  assert.equal(Object.isFrozen(TRACE_FALLBACK), true);
});

test("clock before October 31, 2025 leaves every fixed line out", () => {
  const lines = buildTraceLines(new Date(2025, 2, 2, 14, 5));
  assert.deepEqual(lines, [HEADING, "2025-10-31 14:05  login from mira-laptop", FINAL]);
  assertLoginLines(lines);
});

test("clock after October 31, 2025 leaves every fixed line out", () => {
  const lines = buildTraceLines(new Date(2025, 11, 1, 9, 30));
  assert.deepEqual(lines, [HEADING, "2025-10-31 09:30  login from mira-laptop", FINAL]);
  assertLoginLines(lines);
});

test("clock in 2026 keeps every fixed line, with Today last", () => {
  const lines = buildTraceLines(new Date(2026, 0, 15, 0, 7));
  assert.deepEqual(lines, [
    HEADING,
    ...FIXED_LINES,
    "2026-10-31 00:07  login from mira-laptop",
    FINAL,
  ]);
  assertLoginLines(lines);
});

test("invalid Date uses TRACE_FALLBACK", () => {
  assert.deepEqual({ ...TRACE_FALLBACK }, { year: 2026, hours: 23, minutes: 52 });
  const lines = buildTraceLines(new Date(NaN));
  assert.deepEqual(lines, [
    HEADING,
    ...FIXED_LINES,
    "2026-10-31 23:52  login from mira-laptop",
    FINAL,
  ]);
  assertLoginLines(lines);
});
