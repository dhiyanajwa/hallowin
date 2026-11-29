import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { checkOutput } from "../src/game/puzzle.js";
import { CHAPTER2_SIGNATURE, CHAPTER2_PUZZLE } from "../src/chapters/chapter2.js";
import { CHAPTER3_CONTACT_NAMES, CHAPTER3_PUZZLE } from "../src/chapters/chapter3.js";

// Feature: hallowin-chapters-2-3, Property 3: The new puzzles accept the right output from any program and reject every near miss
// **Validates: Requirements 3.9, 3.10, 6.9, 6.10**

// Known stdout of each Python expression, computed in JavaScript.
const reversed = (s) => [...s].reverse().join("");
const at = (list, i) => list[i < 0 ? list.length + i : i];

const SIG_ASSIGN = `signature = "${CHAPTER2_SIGNATURE}"\n`;
const LIST_ASSIGN =
  "contacts = [" + CHAPTER3_CONTACT_NAMES.map((n) => `"${n}"`).join(", ") + "]\n";

// Chapter 2 templates: each yields a program and the stdout it prints.
const chapter2Templates = (name) => [
  { program: SIG_ASSIGN + "print(signature[::-1])", stdout: reversed(CHAPTER2_SIGNATURE) + "\n" },
  { program: SIG_ASSIGN + 'print("".join(reversed(signature)))', stdout: reversed(CHAPTER2_SIGNATURE) + "\n" },
  { program: SIG_ASSIGN + `${name} = signature[::-1]\nprint(${name})`, stdout: reversed(CHAPTER2_SIGNATURE) + "\n" },
  { program: `print("${reversed(CHAPTER2_SIGNATURE)}")`, stdout: reversed(CHAPTER2_SIGNATURE) + "\n" },
  { program: SIG_ASSIGN + 'print(signature[::-1], end="\\n")', stdout: reversed(CHAPTER2_SIGNATURE) + "\n" },
];

// Chapter 3 templates: each yields a program and the stdout it prints.
const chapter3Templates = (name) => [
  { program: LIST_ASSIGN + "print(contacts[2])", stdout: at(CHAPTER3_CONTACT_NAMES, 2) + "\n" },
  { program: LIST_ASSIGN + "print(contacts[-2])", stdout: at(CHAPTER3_CONTACT_NAMES, -2) + "\n" },
  { program: LIST_ASSIGN + "print(contacts[1 + 1])", stdout: at(CHAPTER3_CONTACT_NAMES, 1 + 1) + "\n" },
  { program: LIST_ASSIGN + `${name} = contacts[2]\nprint(${name})`, stdout: at(CHAPTER3_CONTACT_NAMES, 2) + "\n" },
  { program: `print("${CHAPTER3_CONTACT_NAMES[2]}")`, stdout: at(CHAPTER3_CONTACT_NAMES, 2) + "\n" },
];

const PUZZLES = [
  { puzzle: CHAPTER2_PUZZLE, templates: chapter2Templates },
  { puzzle: CHAPTER3_PUZZLE, templates: chapter3Templates },
];

// Python identifiers that do not clash with keywords or names used in the templates.
const RESERVED = [
  "print", "end", "if", "in", "is", "or", "as", "and", "not", "del", "for", "def", "try",
  "signature", "contacts", "reversed",
];
const varName = fc.stringMatching(/^[a-z][a-z0-9_]{0,8}$/).filter((n) => !RESERVED.includes(n));

// One puzzle, one template index, and one generated variable name.
const pick = fc.record({
  p: fc.integer({ min: 0, max: PUZZLES.length - 1 }),
  i: fc.integer({ min: 0, max: 4 }),
  name: varName,
});

test("Property 3: every template program's known stdout is accepted", () => {
  fc.assert(
    fc.property(pick, ({ p, i, name }) => {
      const { puzzle, templates } = PUZZLES[p];
      const { program, stdout } = templates(name)[i];
      assert.ok(program.includes("print("));
      assert.equal(checkOutput(stdout, puzzle.expectedOutput).correct, true);
      assert.equal(checkOutput(stdout.slice(0, -1), puzzle.expectedOutput).correct, true);
    }),
    { numRuns: 200 }
  );
});

test("Property 3: single-character mutations of the printed text are rejected", () => {
  // Printable ASCII plus whitespace and non-ASCII characters near the answers.
  const ch = fc.oneof(fc.char(), fc.constantFrom(" ", "\t", "\r", "\n", "é", "N", "C", "\u00a0"));
  const mutation = fc.record({
    kind: fc.constantFrom("insert", "delete", "replace"),
    pos: fc.nat(),
    ch,
  });
  fc.assert(
    fc.property(pick, mutation, ({ p, i, name }, m) => {
      const { puzzle, templates } = PUZZLES[p];
      const body = templates(name)[i].stdout.slice(0, -1);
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
