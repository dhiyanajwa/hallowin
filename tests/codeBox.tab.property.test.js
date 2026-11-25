import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { handleCodeBoxKeydown } from "../src/chapters/tutorial.js";

// Feature: hallowin-phase1-intro, Property 12: Tab in the Code_Box never inserts a tab character
// **Validates: Requirements 12.4**

// Fake textarea: default Tab behavior (when not prevented) would insert "\t".
function makeFakeDialog(controlCount) {
  const doc = { activeElement: null };
  const make = () => ({ focus() { doc.activeElement = this; } });
  const codeBox = { ...make(), value: "", selectionStart: 0, selectionEnd: 0 };
  codeBox.focus = function () { doc.activeElement = this; };
  const others = Array.from({ length: controlCount }, make);
  const items = [codeBox, ...others];
  const container = { querySelectorAll: () => items };
  return { doc, codeBox, others, container };
}

test("Property 12: Tab leaves Code_Box text unchanged, inserts no tab, and moves focus", () => {
  fc.assert(
    fc.property(
      fc.string({ maxLength: 200 }).filter((s) => !s.includes("\t")),
      fc.nat(),
      fc.boolean(),
      fc.integer({ min: 1, max: 4 }),
      (text, cursorPick, shiftKey, controlCount) => {
        const { doc, codeBox, others, container } = makeFakeDialog(controlCount);
        codeBox.value = text;
        codeBox.selectionStart = codeBox.selectionEnd = cursorPick % (text.length + 1);
        codeBox.focus();

        const event = {
          key: "Tab",
          shiftKey,
          defaultPrevented: false,
          preventDefault() { this.defaultPrevented = true; },
          stopPropagation() {},
        };
        const action = handleCodeBoxKeydown(event, {
          container,
          codeBox,
          noteKeystroke: () => {},
          onRun: () => assert.fail("Tab must not run code"),
        });

        // Browser default for Tab in a textarea would not insert a tab either,
        // but we require the handler to take over and never mutate the text.
        assert.equal(action, "tab");
        assert.ok(event.defaultPrevented);
        assert.equal(codeBox.value, text);
        assert.ok(!codeBox.value.includes("\t"));
        assert.notEqual(doc.activeElement, codeBox);
        assert.ok(others.includes(doc.activeElement));
      }
    ),
    { numRuns: 200 }
  );
});
