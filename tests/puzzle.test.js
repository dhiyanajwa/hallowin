import { test } from "node:test";
import assert from "node:assert/strict";
import { checkOutput, validatePuzzleDefinition } from "../src/game/puzzle.js";

test("checkOutput compares after stripping one trailing newline", () => {
  assert.equal(checkOutput("", "").correct, true);
  assert.equal(checkOutput("", "open").correct, false);
  assert.equal(checkOutput("open\n", "open").correct, true);
  assert.equal(checkOutput("open\n\n", "open").correct, false);
  assert.equal(checkOutput(" open", "open").correct, false);
});

test("checkOutput rejects non-string stdout", () => {
  for (const v of [undefined, null, 42, {}, ["open"]]) {
    assert.equal(checkOutput(v, "open").correct, false);
  }
});

const good = () => ({
  id: "p",
  prompt: "do it",
  starterCode: "print(1)",
  expectedOutput: "1",
  hints: ["a", "b", "c"],
  successText: "ok",
});

test("validatePuzzleDefinition accepts a good definition", () => {
  assert.deepEqual(validatePuzzleDefinition(good()), []);
});

test("validatePuzzleDefinition rejects wrong hint counts", () => {
  assert.notEqual(validatePuzzleDefinition({ ...good(), hints: ["a", "b"] }).length, 0);
  assert.notEqual(validatePuzzleDefinition({ ...good(), hints: ["a", "b", "c", "d"] }).length, 0);
});

test("validatePuzzleDefinition reports missing fields", () => {
  for (const key of ["id", "prompt", "starterCode", "expectedOutput", "hints", "successText"]) {
    const def = good();
    delete def[key];
    assert.notEqual(validatePuzzleDefinition(def).length, 0, key);
  }
});

test("validatePuzzleDefinition handles null without throwing", () => {
  assert.notEqual(validatePuzzleDefinition(null).length, 0);
});
