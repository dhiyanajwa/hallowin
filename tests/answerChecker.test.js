import { test } from "node:test";
import assert from "node:assert/strict";
import { checkAnswer } from "../src/game/answerChecker.js";

// Programs paired with the stdout Python produces for them.
const programs = [
  { source: 'print("open")', stdout: "open\n" },
  { source: "print('open')", stdout: "open\n" },
  { source: 'print("op" + "en")', stdout: "open\n" },
  { source: 'x = "open"\nprint(x)', stdout: "open\n" },
  { source: 'print("""open""")', stdout: "open\n" },
];

test("accepts output of each listed program", () => {
  for (const { source, stdout } of programs) {
    assert.equal(checkAnswer(stdout).correct, true, source);
  }
});

test('accepts "open" and "open\\n"', () => {
  assert.equal(checkAnswer("open").correct, true);
  assert.equal(checkAnswer("open\n").correct, true);
});

test("rejects wrong outputs", () => {
  for (const out of ["Open", "OPEN", " open", "open ", "opened", "", "open\nopen"]) {
    assert.equal(checkAnswer(out).correct, false, JSON.stringify(out));
  }
});

test("rejects extra trailing newlines", () => {
  assert.equal(checkAnswer("open\n\n").correct, false);
});

test("result depends on output only, not on source text", () => {
  // Source containing "open" but wrong output is rejected.
  assert.equal(checkAnswer("opened\n", 'print("open")').correct, false);
  assert.equal(checkAnswer("", 'x = "open"').correct, false);
  // Correct output is accepted whatever the source says.
  assert.equal(checkAnswer("open\n", 'print("closed")').correct, true);
  // Same output with different sources gives the same result.
  for (const { source } of programs) {
    assert.deepEqual(checkAnswer("open\n", source), checkAnswer("open\n"));
    assert.deepEqual(checkAnswer("nope\n", source), checkAnswer("nope\n"));
  }
});

test("returns the same result on repeated calls", () => {
  assert.deepEqual(checkAnswer("open\n"), checkAnswer("open\n"));
  assert.deepEqual(checkAnswer("Open"), checkAnswer("Open"));
});
