// Answer_Checker: pure function, no DOM, Pyodide, or storage access.
// It only sees the captured stdout, never the player's source code.
import { checkOutput } from "./puzzle.js";

const EXPECTED_OUTPUT = "open";

export function checkAnswer(stdout) {
  return checkOutput(stdout, EXPECTED_OUTPUT);
}
