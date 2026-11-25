import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { connectRunner, handleCodeBoxKeydown } from "../src/chapters/tutorial.js";

// Feature: hallowin-phase1-intro, Property 14: Run request forwards code unmodified
// **Validates: Requirements 5.1**

// Fake PythonRunner that records the exact arguments passed to run().
function makeFakeRunner() {
  return {
    status: "ready",
    onStatusChange: null,
    calls: [],
    run(code) {
      this.calls.push(code);
      return Promise.resolve({ stdout: "" });
    },
    restart: () => Promise.resolve(),
  };
}

function makeFakeUi(code) {
  return {
    codeBox: { value: code },
    runButton: { disabled: false },
    status: { textContent: "" },
    feedback: { textContent: "" },
    getCode() {
      return this.codeBox.value;
    },
  };
}

// Any string, including whitespace-only, tabs, CRLF, quotes, backslashes,
// and unicode, to catch trimming or escaping.
const anyCode = fc.oneof(
  fc.string({ maxLength: 200 }),
  fc.fullUnicodeString({ maxLength: 100 }),
  fc
    .array(fc.constantFrom(" ", "\t", "\n", "\r\n", '"', "'", "\\", "\\n", "é", "print"), {
      maxLength: 30,
    })
    .map((parts) => parts.join(""))
);

test("Property 14: Run button path forwards the exact Code_Box text", async () => {
  await fc.assert(
    fc.asyncProperty(anyCode, async (code) => {
      const runner = makeFakeRunner();
      const ui = makeFakeUi(code);
      const connection = connectRunner(ui, runner, {});
      await connection.run(ui.getCode());
      assert.equal(runner.calls.length, 1);
      assert.ok(Object.is(runner.calls[0], code));
      connection.dispose();
    }),
    { numRuns: 200 }
  );
});

test("Property 14: Ctrl+Enter path forwards the exact Code_Box text", async () => {
  await fc.assert(
    fc.asyncProperty(anyCode, async (code) => {
      const runner = makeFakeRunner();
      const ui = makeFakeUi(code);
      const connection = connectRunner(ui, runner, {});
      const pending = [];
      const event = {
        key: "Enter",
        ctrlKey: true,
        shiftKey: false,
        preventDefault() {},
        stopPropagation() {},
      };
      const action = handleCodeBoxKeydown(event, {
        container: { querySelectorAll: () => [ui.codeBox] },
        codeBox: ui.codeBox,
        noteKeystroke: () => {},
        onRun: () => pending.push(connection.run(ui.getCode())),
      });
      assert.equal(action, "run");
      await Promise.all(pending);
      assert.equal(runner.calls.length, 1);
      assert.ok(Object.is(runner.calls[0], code));
      connection.dispose();
    }),
    { numRuns: 200 }
  );
});
