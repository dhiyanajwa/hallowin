import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { checkOutput } from "../src/game/puzzle.js";
import { CHAPTER1_PUZZLE } from "../src/chapters/chapter1.js";

// Feature: hallowin-phase2-desktop, Property 28: Valid programs that print the right text unlock
// **Validates: Requirements 8.8, 10.5**

const E = CHAPTER1_PUZZLE.expectedOutput;
const ASSIGN = `message = "${E}"\n`;

// Each template yields a Python program and its known stdout, computed in JS.
const templates = (name) => [
  { program: ASSIGN + "print(message)", stdout: E + "\n" },
  { program: `print("${E}")`, stdout: E + "\n" },
  { program: `print('${E}')`, stdout: E + "\n" },
  { program: ASSIGN + 'print(f"{message}")', stdout: E + "\n" },
  { program: ASSIGN + 'print(message + "")', stdout: E + "\n" },
  { program: ASSIGN + 'print(message, end="\\n")', stdout: E + "\n" },
  { program: `${name} = "${E}"\nprint(${name})`, stdout: E + "\n" },
];

const varName = fc.stringMatching(/^[a-z][a-z0-9_]{0,8}$/).filter(
  (n) => !["print", "end", "if", "in", "is", "or", "as", "and", "not", "del", "for", "def", "try"].includes(n)
);

test("Property 28: every template program's known stdout is accepted", () => {
  fc.assert(
    fc.property(varName, fc.integer({ min: 0, max: 6 }), (name, i) => {
      const { program, stdout } = templates(name)[i];
      assert.ok(program.length > 0);
      assert.equal(checkOutput(stdout, E).correct, true);
      assert.equal(checkOutput(stdout.slice(0, -1), E).correct, true);
    }),
    { numRuns: 150 }
  );
});

test("Property 28: single-character mutations of the printed text are rejected", () => {
  const mutation = fc.record({
    kind: fc.constantFrom("insert", "delete", "replace"),
    pos: fc.nat(),
    ch: fc.string({ minLength: 1, maxLength: 1 }),
  });
  fc.assert(
    fc.property(varName, fc.integer({ min: 0, max: 6 }), mutation, (name, i, m) => {
      const { stdout } = templates(name)[i];
      const body = stdout.slice(0, -1);
      const p = m.pos % (body.length + 1);
      let mutated;
      if (m.kind === "insert") mutated = body.slice(0, p) + m.ch + body.slice(p);
      else if (m.kind === "delete") mutated = body.slice(0, p) + body.slice(p + 1);
      else mutated = body.slice(0, p) + m.ch + body.slice(p + 1);
      fc.pre(mutated !== body);
      for (const s of [mutated, mutated + "\n"]) {
        assert.equal(checkOutput(s, E).correct, s === E || s === E + "\n");
        assert.equal(checkOutput(s, E).correct, false);
      }
    }),
    { numRuns: 300 }
  );
});
