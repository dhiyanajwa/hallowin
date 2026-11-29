import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { checkOutput } from "../src/game/puzzle.js";
import { CHAPTER4_FRAGMENTS, CHAPTER4_PUZZLE } from "../src/chapters/chapter4.js";
import { CHAPTER5_ENTRY, CHAPTER5_PUZZLE } from "../src/chapters/chapter5.js";
import { CHAPTER6_SOURCE, CHAPTER6_PUZZLE } from "../src/chapters/chapter6.js";

// Feature: hallowin-chapters-4-6-ending, Property 6: The new puzzles accept the right output from any program and reject every near miss
// **Validates: Requirements 3.9, 3.10, 5.9, 5.10, 9.9, 9.10**

// Known stdout of each template, computed in JavaScript from the chapter data.
const PATH = CHAPTER4_FRAGMENTS.join("");
const DOOR = CHAPTER5_ENTRY === "unknown" ? "ALERT" : "ok";
const LOGIN = "login from " + CHAPTER6_SOURCE;

const FRAG_ASSIGN =
  "fragments = [" + CHAPTER4_FRAGMENTS.map((f) => `"${f}"`).join(", ") + "]\n";
const ENTRY_ASSIGN = `entry = "${CHAPTER5_ENTRY}"\n`;
const DOOR_IF = (v) => `if ${v} == "unknown":\n    print("ALERT")\nelse:\n    print("ok")`;
const FIND_SOURCE = (param) => `def find_source(${param}):\n    return "login from " + ${param}\n`;

// Chapter 4 templates: loop with +, "".join, a generated variable name, the literal.
const chapter4Templates = (name) => [
  {
    program: FRAG_ASSIGN + 'path = ""\nfor part in fragments:\n    path = path + part\nprint(path)',
    stdout: PATH + "\n",
  },
  { program: FRAG_ASSIGN + 'print("".join(fragments))', stdout: PATH + "\n" },
  {
    program: FRAG_ASSIGN + `${name} = ""\nfor part in fragments:\n    ${name} = ${name} + part\nprint(${name})`,
    stdout: PATH + "\n",
  },
  { program: `print("${PATH}")`, stdout: PATH + "\n" },
];

// Chapter 5 templates: == with the literal, a generated variable name, the literal print.
const chapter5Templates = (name) => [
  { program: ENTRY_ASSIGN + DOOR_IF("entry"), stdout: DOOR + "\n" },
  { program: `${name} = "${CHAPTER5_ENTRY}"\n` + DOOR_IF(name), stdout: DOOR + "\n" },
  { program: 'print("ALERT")', stdout: "ALERT\n" },
];

// Chapter 6 templates: the parameter, a generated parameter name, the literal.
const chapter6Templates = (name) => [
  { program: FIND_SOURCE("ip") + `print(find_source("${CHAPTER6_SOURCE}"))`, stdout: LOGIN + "\n" },
  { program: FIND_SOURCE(name) + `print(find_source("${CHAPTER6_SOURCE}"))`, stdout: LOGIN + "\n" },
  { program: `print("${LOGIN}")`, stdout: LOGIN + "\n" },
];

const PUZZLES = [
  { puzzle: CHAPTER4_PUZZLE, templates: chapter4Templates },
  { puzzle: CHAPTER5_PUZZLE, templates: chapter5Templates },
  { puzzle: CHAPTER6_PUZZLE, templates: chapter6Templates },
];

// Python keywords and template names a generated identifier must not clash with.
const RESERVED = [
  "and", "as", "assert", "async", "await", "break", "class", "continue", "def", "del",
  "elif", "else", "except", "finally", "for", "from", "global", "if", "import", "in",
  "is", "lambda", "nonlocal", "not", "or", "pass", "raise", "return", "try", "while",
  "with", "yield", "print", "end",
  "fragments", "path", "part", "entry", "ip", "find_source",
];
const varName = fc.stringMatching(/^[a-z][a-z0-9_]{0,8}$/).filter((n) => !RESERVED.includes(n));

// One puzzle, one template index (wrapped to the puzzle's list), and one generated name.
const pick = fc.record({
  p: fc.integer({ min: 0, max: PUZZLES.length - 1 }),
  i: fc.nat(),
  name: varName,
});

// The template chosen by a pick.
function chosen({ p, i, name }) {
  const { puzzle, templates } = PUZZLES[p];
  const list = templates(name);
  return { puzzle, ...list[i % list.length] };
}

test("Property 6: every template program's known stdout is accepted", () => {
  fc.assert(
    fc.property(pick, (pk) => {
      const { puzzle, program, stdout } = chosen(pk);
      assert.ok(program.includes("print("));
      assert.equal(checkOutput(stdout, puzzle.expectedOutput).correct, true);
      assert.equal(checkOutput(stdout.slice(0, -1), puzzle.expectedOutput).correct, true);
    }),
    { numRuns: 200 }
  );
});

test("Property 6: single-character mutations of the expected text are rejected", () => {
  // Any character, plus whitespace and characters close to the answers.
  const ch = fc.oneof(
    fc.char(),
    fc.constantFrom(" ", "\t", "\r", "\n", "\u00a0", "é", "/", "_", ".", "-", "A", "a", "T", "t")
  );
  const mutation = fc.record({
    kind: fc.constantFrom("insert", "delete", "replace"),
    pos: fc.nat(),
    ch,
  });
  fc.assert(
    fc.property(pick, mutation, (pk, m) => {
      const { puzzle, stdout } = chosen(pk);
      const body = stdout.slice(0, -1);
      const k = m.pos % (body.length + (m.kind === "insert" ? 1 : 0));
      let mutated;
      if (m.kind === "insert") mutated = body.slice(0, k) + m.ch + body.slice(k);
      else if (m.kind === "delete") mutated = body.slice(0, k) + body.slice(k + 1);
      else mutated = body.slice(0, k) + m.ch + body.slice(k + 1);
      // Skip no-op replacements, and a newline appended at the end, which is the
      // one trailing newline the checker allows, not a change to the printed text.
      fc.pre(mutated !== body && mutated !== body + "\n");
      for (const s of [mutated, mutated + "\n"]) {
        assert.equal(checkOutput(s, puzzle.expectedOutput).correct, false, JSON.stringify(s));
      }
    }),
    { numRuns: 300 }
  );
});

test('Property 6: "ok" is always rejected for Chapter 5', () => {
  fc.assert(
    fc.property(fc.constantFrom("ok", "ok\n"), (s) => {
      assert.equal(checkOutput(s, CHAPTER5_PUZZLE.expectedOutput).correct, false);
    }),
    { numRuns: 100 }
  );
});
