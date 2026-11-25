import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import {
  createState, openWindow, focusWindow, closeWindow, minimizeWindow, toggleMaximize,
  moveWindow, resizeWindow, setRect, reclampAll, taskbarClick, topmostVisibleId, workArea, MIN_W, MIN_H,
} from "../src/os/windowModel.js";
// Feature: hallowin-phase2-desktop, Property 21: Rectangles stay inside the Work_Area
// **Validates: Requirements 5.2, 5.3, 5.11**

const ids = ["a", "b", "c", "d", "e"];
const idArb = fc.constantFrom(...ids);
const screenArb = fc.record({
  width: fc.integer({ min: 320, max: 3840 }),
  height: fc.integer({ min: 240, max: 2160 }),
});
const opArb = fc.oneof(
  fc.record({ t: fc.constant("open"), id: idArb, w: fc.integer({ min: 100, max: 2000 }), h: fc.integer({ min: 100, max: 2000 }) }),
  fc.record({ t: fc.constant("focus"), id: idArb }),
  fc.record({ t: fc.constant("close"), id: idArb }),
  fc.record({ t: fc.constant("min"), id: idArb }),
  fc.record({ t: fc.constant("max"), id: idArb }),
  fc.record({ t: fc.constant("move"), id: idArb, dx: fc.integer({ min: -3000, max: 3000 }), dy: fc.integer({ min: -3000, max: 3000 }) }),
  fc.record({ t: fc.constant("resize"), id: idArb, edge: fc.constantFrom("n", "s", "e", "w", "ne", "nw", "se", "sw"), dx: fc.integer({ min: -3000, max: 3000 }), dy: fc.integer({ min: -3000, max: 3000 }) }),
  fc.record({ t: fc.constant("setRect"), id: idArb, x: fc.integer({ min: -500, max: 4000 }), y: fc.integer({ min: -500, max: 4000 }), w: fc.integer({ min: 0, max: 4000 }), h: fc.integer({ min: 0, max: 4000 }) }),
  fc.record({ t: fc.constant("taskbar"), id: idArb }),
  fc.record({ t: fc.constant("reclamp"), screen: screenArb })
);
const seqArb = fc.record({ screen: screenArb, ops: fc.array(opArb, { maxLength: 40 }) });

function apply(s, op, ctx) {
  switch (op.t) {
    case "open": return openWindow(s, { id: op.id, title: op.id, w: op.w, h: op.h }, ctx.screen);
    case "focus": return focusWindow(s, op.id);
    case "close": return closeWindow(s, op.id);
    case "min": return minimizeWindow(s, op.id);
    case "max": return toggleMaximize(s, op.id, ctx.screen);
    case "move": return moveWindow(s, op.id, op.dx, op.dy, ctx.screen);
    case "resize": return resizeWindow(s, op.id, op.edge, op.dx, op.dy, ctx.screen);
    case "setRect": return setRect(s, op.id, { x: op.x, y: op.y, w: op.w, h: op.h }, ctx.screen);
    case "taskbar": return taskbarClick(s, op.id);
    case "reclamp": ctx.screen = op.screen; return reclampAll(s, ctx.screen);
    default: return s;
  }
}
test("Property 21: visible windows stay inside the work area with minimum size", () => {
  fc.assert(
    fc.property(seqArb, ({ screen, ops }) => {
      const ctx = { screen };
      let s = createState();
      for (const op of ops) {
        s = apply(s, op, ctx);
        const area = workArea(ctx.screen);
        for (const id of s.order) {
          const win = s.windows[id];
          if (win.minimized) continue;
          if (win.maximized) {
            assert.deepEqual({ x: win.x, y: win.y, w: win.w, h: win.h }, area);
            continue;
          }
          assert.ok(win.x >= area.x && win.y >= area.y);
          assert.ok(win.x + win.w <= area.x + area.w);
          assert.ok(win.y + win.h <= area.y + area.h);
          assert.ok(win.w >= Math.min(MIN_W, area.w));
          assert.ok(win.h >= Math.min(MIN_H, area.h));
        }
      }
    }),
    { numRuns: 200 }
  );
});