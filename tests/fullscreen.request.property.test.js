import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { makeFullscreenDoc, makeAnnouncer } from "./fakeFullscreen.js";
import { createFullscreenToggle } from "../src/os/fullscreen.js";
// Feature: hallowin-fullscreen-toggle, Property 2: Activation maps to exactly one correct, gesture-scoped API call
// **Validates: Requirements 2.1, 2.2, 2.3, 2.4**

// Timeline steps, as in design.md "Testing Strategy". `pick` selects a button.
const step = fc.oneof(
  { weight: 2, arbitrary: fc.constant({ op: "mountControlsButton" }) },
  { weight: 2, arbitrary: fc.constant({ op: "mountTrayButton" }) },
  { weight: 1, arbitrary: fc.record({ op: fc.constant("releaseRandomButton"), pick: fc.nat() }) },
  { weight: 5, arbitrary: fc.record({ op: fc.constant("activateRandomButton"), pick: fc.nat() }) },
  { weight: 2, arbitrary: fc.constant({ op: "acceptPending" }) },
  { weight: 1, arbitrary: fc.constant({ op: "rejectPendingPromise" }) },
  { weight: 1, arbitrary: fc.constant({ op: "errorPending" }) },
  {
    weight: 1,
    arbitrary: fc.record({ op: fc.constant("rejectPendingBoth"), eventFirst: fc.boolean() }),
  },
  { weight: 1, arbitrary: fc.constant({ op: "browserExit" }) },
  { weight: 1, arbitrary: fc.constant({ op: "throwOnNextCall" }) },
  { weight: 1, arbitrary: fc.constant({ op: "noPromiseOnNextCall" }) },
  { weight: 2, arbitrary: fc.constant({ op: "advance" }) }
);

const setup = fc.record({
  mode: fc.constantFrom("standard", "webkit"),
  fullscreen: fc.boolean(),
  fireBoth: fc.boolean(),
});

test("Property 2: each activation makes exactly one correct call inside the click, or none while pending", async () => {
  await fc.assert(
    fc.asyncProperty(setup, fc.array(step, { minLength: 5, maxLength: 40, size: "max" }), async (opts, steps) => {
      const fs = makeFullscreenDoc(opts);
      const announcer = makeAnnouncer();
      const toggle = createFullscreenToggle({ doc: fs.doc, announce: announcer.announce });

      // Independent model of the toggle's Pending_Request.
      // `outstanding` holds promise-returning calls the toggle has not yet seen end.
      const outstanding = new Set();
      let settledUnflushed = []; // promise calls settled whose handlers have not run yet
      const nextCall = { throw: false, noPromise: false }; // mirrors the fake's flags
      const mounted = [];
      const listening = () => mounted.length > 0; // document listeners exist only while mounted

      // A change or error event ends the request only if the toggle hears it.
      const sawEvent = () => {
        if (listening()) outstanding.clear();
      };

      const mount = (opt) => {
        const button = toggle.createButton(opt);
        // Probe runs after the toggle's own click listener, still inside the dispatch.
        button.addEventListener("click", () => {
          button.callsInsideClick = fs.calls.length;
        });
        mounted.push(button);
      };

      for (const s of steps) {
        switch (s.op) {
          case "mountControlsButton":
            mount({ className: "control-button fullscreen-toggle" });
            break;
          case "mountTrayButton":
            mount({ className: "taskbar__btn taskbar__fullscreen", doc: fs.doc });
            break;
          case "releaseRandomButton": {
            if (mounted.length === 0) break;
            const [button] = mounted.splice(s.pick % mounted.length, 1);
            toggle.releaseButton(button);
            break;
          }
          case "activateRandomButton": {
            if (mounted.length === 0) break;
            const button = mounted[s.pick % mounted.length];
            const wasOn = fs.isFullscreen();
            const before = fs.calls.length;
            const expectCall = outstanding.size === 0;
            button.callsInsideClick = undefined;
            button.dispatch("click", { type: "click" });
            const after = fs.calls.length;

            // Gesture-scoped: the call is already recorded inside the click dispatch (R2.4).
            assert.equal(button.callsInsideClick, after, "call made outside the click handler");
            // Exactly one call when idle, none while pending (R2.3).
            assert.equal(after - before, expectCall ? 1 : 0);
            if (!expectCall) break;

            // The right call for the state before the click (R2.1, R2.2).
            const rec = fs.calls[after - 1];
            if (wasOn) {
              assert.equal(rec.kind, "exit");
              assert.equal(rec.method, fs.names.exit);
              assert.equal(rec.thisArg, fs.doc);
            } else {
              assert.equal(rec.kind, "enter");
              assert.equal(rec.method, fs.names.request);
              assert.equal(rec.thisArg, fs.target);
            }

            // Model the outcome of the call, mirroring the fake's flag order.
            if (nextCall.throw) {
              nextCall.throw = false;
              assert.equal(rec.threw, true);
            } else if (nextCall.noPromise) {
              nextCall.noPromise = false;
              assert.equal(rec.returnedPromise, false);
            } else {
              assert.equal(rec.returnedPromise, true);
              outstanding.add(rec);
            }
            break;
          }
          case "acceptPending": {
            const rec = fs.pending();
            if (!fs.acceptPending()) break;
            sawEvent();
            if (rec.returnedPromise) settledUnflushed.push(rec);
            break;
          }
          case "rejectPendingPromise": {
            const rec = fs.pending();
            if (!fs.rejectPendingPromise()) break;
            if (rec.returnedPromise) settledUnflushed.push(rec);
            break;
          }
          case "errorPending":
            if (fs.errorPending()) sawEvent();
            break;
          case "rejectPendingBoth": {
            const rec = fs.pending();
            if (!fs.rejectPendingBoth({ eventFirst: s.eventFirst })) break;
            sawEvent();
            if (rec.returnedPromise) settledUnflushed.push(rec);
            break;
          }
          case "browserExit":
            if (fs.browserExit()) sawEvent();
            break;
          case "throwOnNextCall":
            fs.throwOnNextCall();
            nextCall.throw = true;
            break;
          case "noPromiseOnNextCall":
            fs.noPromiseOnNextCall();
            nextCall.noPromise = true;
            break;
          case "advance":
            await fs.flush();
            // Promise handlers ran; a settled current request ends (stale ones are not tracked).
            for (const rec of settledUnflushed) outstanding.delete(rec);
            settledUnflushed = [];
            break;
        }
        // At most one request is outstanding at any time.
        assert.ok(outstanding.size <= 1, `outstanding requests: ${outstanding.size}`);
      }
      toggle.destroy();
    }),
    { numRuns: 200 }
  );
});
