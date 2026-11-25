// Answer_Checker: pure function, no DOM, Pyodide, or storage access.
// It only sees the captured stdout, never the player's source code.

const EXPECTED_OUTPUT = "open";

// Strip exactly one trailing newline, then compare for exact equality.
export function checkAnswer(stdout) {
  if (typeof stdout !== "string") return { correct: false };
  const normalized = stdout.endsWith("\n") ? stdout.slice(0, -1) : stdout;
  return { correct: normalized === EXPECTED_OUTPUT };
}
