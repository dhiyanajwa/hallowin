// Puzzle helpers: pure functions, no DOM, Pyodide, or storage access.

// Strip exactly one trailing newline, then compare for exact equality.
export function checkOutput(stdout, expectedOutput) {
  if (typeof stdout !== "string") return { correct: false };
  const normalized = stdout.endsWith("\n") ? stdout.slice(0, -1) : stdout;
  return { correct: normalized === expectedOutput };
}

const isNonEmptyString = (v) => typeof v === "string" && v.length > 0;

// Returns a list of problems. An empty list means the definition is valid. Never throws.
export function validatePuzzleDefinition(def) {
  const problems = [];
  try {
    if (def === null || typeof def !== "object" || Array.isArray(def)) {
      return ["definition must be an object"];
    }
    for (const key of ["id", "prompt", "starterCode", "successText"]) {
      if (!isNonEmptyString(def[key])) problems.push(`${key} must be a non-empty string`);
    }
    if (typeof def.expectedOutput !== "string") {
      problems.push("expectedOutput must be a string");
    }
    if (!Array.isArray(def.hints) || def.hints.length !== 3) {
      problems.push("hints must be an array of exactly 3 strings");
    } else if (!def.hints.every((h) => typeof h === "string")) {
      problems.push("hints must contain only strings");
    }
    if (def.lesson !== undefined) {
      if (
        !Array.isArray(def.lesson) ||
        def.lesson.length < 1 ||
        def.lesson.length > 3 ||
        !def.lesson.every((l) => typeof l === "string")
      ) {
        problems.push("lesson must be an array of 1 to 3 strings");
      }
    }
    if (def.wrongText !== undefined && typeof def.wrongText !== "string") {
      problems.push("wrongText must be a string");
    }
    if (def.fileId !== undefined && !isNonEmptyString(def.fileId)) {
      problems.push("fileId must be a non-empty string");
    }
  } catch {
    problems.push("definition could not be inspected");
  }
  return problems;
}
