import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { handleCodeBoxKeydown } from "../src/chapters/tutorial.js";

// Feature: hallowin-phase1-intro, Property 13: Code_Box preserves arbitrary multi-line input
// **Validates: Requirements 4.4**

// Fake textarea that applies default typing behavior for any key the handler
// does not prevent, like a browser would. Enter inserts "\n".
function typeInto(text) {
  const codeBox = { value: "" };
  const container = { querySelectorAll: () => [codeBox] };
  for (const ch of text) {
    const event = {
      key: ch === "\n" ? "Enter" : ch,
      ctrlKey: false,
      shiftKey: false,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() {},
    };
    handleCodeBoxKeydown(event, {
      container,
      codeBox,
      noteKeystroke: () => {},
      onRun: () => assert.fail("plain Enter must not run code"),
    });
    if (!event.defaultPrevented) codeBox.value += ch;
  }
  return codeBox.value;
}

// Strings with at least one newline; excludes Tab (handled by Property 12).
const multiLine = fc
  .array(fc.string({ maxLength: 30 }).map((s) => s.replace(/[\t\r\n]/g, "")), {
    minLength: 2,
    maxLength: 8,
  })
  .map((lines) => lines.join("\n"));

test("Property 13: typed multi-line text is stored exactly, newlines intact", () => {
  fc.assert(
    fc.property(multiLine, (text) => {
      assert.ok(text.includes("\n"));
      assert.equal(typeInto(text), text);
    }),
    { numRuns: 200 }
  );
});

test("Property 13: leading, trailing, and consecutive newlines are preserved", () => {
  assert.equal(typeInto("\n\nprint(1)\n\n"), "\n\nprint(1)\n\n");
});
