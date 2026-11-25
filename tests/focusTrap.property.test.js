import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { createFocusTrap } from "../src/game/focusTrap.js";

// Feature: hallowin-phase1-intro, Property 7: Focus stays trapped while a modal dialog is open
// **Validates: Requirements 3.6**

// Minimal fake DOM. `outside` elements live in the page but not in the dialog.
// Default Tab behavior (when the trap does not preventDefault) moves focus to
// the next/previous element in the whole page order, like a browser would.
function makeFakeDom(innerCount, outsideBefore, outsideAfter) {
  const doc = { activeElement: null };
  const make = (name) => ({ name, focus() { doc.activeElement = this; } });
  const before = Array.from({ length: outsideBefore }, (_, i) => make(`before${i}`));
  const inner = Array.from({ length: innerCount }, (_, i) => make(`inner${i}`));
  const after = Array.from({ length: outsideAfter }, (_, i) => make(`after${i}`));
  const pageOrder = [...before, ...inner, ...after];
  const listeners = [];
  const container = {
    querySelectorAll: () => inner,
    addEventListener: (type, fn) => type === "keydown" && listeners.push(fn),
    removeEventListener: (type, fn) => {
      const i = listeners.indexOf(fn);
      if (type === "keydown" && i >= 0) listeners.splice(i, 1);
    },
  };

  function pressTab(shiftKey) {
    const event = {
      key: "Tab",
      shiftKey,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
    };
    listeners.forEach((fn) => fn(event));
    if (!event.defaultPrevented) {
      // Browser default: move through the page tab order.
      const idx = pageOrder.indexOf(doc.activeElement);
      const next = shiftKey
        ? (idx <= 0 ? pageOrder.length - 1 : idx - 1)
        : (idx + 1) % pageOrder.length;
      if (pageOrder.length > 0) pageOrder[next].focus();
    }
  }

  return { doc, container, inner, before, after, pressTab, listeners };
}

test("Property 7: focus always stays on a dialog element across Tab / Shift+Tab sequences", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 8 }),
      fc.integer({ min: 0, max: 3 }),
      fc.integer({ min: 0, max: 3 }),
      fc.nat(),
      fc.array(fc.boolean(), { minLength: 0, maxLength: 60 }),
      (innerCount, outsideBefore, outsideAfter, startPick, presses) => {
        const dom = makeFakeDom(innerCount, outsideBefore, outsideAfter);
        createFocusTrap(dom.container, { doc: dom.doc });
        // Initial focus is placed inside the dialog on open.
        dom.inner[startPick % innerCount].focus();

        for (const shift of presses) {
          dom.pressTab(shift);
          assert.ok(
            dom.inner.includes(dom.doc.activeElement),
            "focus escaped the dialog"
          );
        }
      }
    ),
    { numRuns: 200 }
  );
});

test("Property 7: focus that starts outside the dialog is pulled back in on Tab", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 6 }),
      fc.integer({ min: 1, max: 3 }),
      fc.boolean(),
      (innerCount, outsideBefore, shift) => {
        const dom = makeFakeDom(innerCount, outsideBefore, 0);
        createFocusTrap(dom.container, { doc: dom.doc });
        dom.before[0].focus();
        dom.pressTab(shift);
        assert.ok(dom.inner.includes(dom.doc.activeElement));
      }
    ),
    { numRuns: 100 }
  );
});

test("release() removes the trap handler", () => {
  const dom = makeFakeDom(2, 1, 1);
  const trap = createFocusTrap(dom.container, { doc: dom.doc });
  assert.equal(dom.listeners.length, 1);
  trap.release();
  assert.equal(dom.listeners.length, 0);
});
