import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { makeFullscreenDoc, makeAnnouncer } from "./fakeFullscreen.js";
import { createFullscreenToggle, FULLSCREEN_UNAVAILABLE_TEXT } from "../src/os/fullscreen.js";
// Feature: hallowin-fullscreen-toggle, Property 3: A failed, throwing, or promise-less request ends the Pending_Request and announces correctly
// **Validates: Requirements 4.3, 4.5**

// Outcomes the browser can give a normal (promise-returning) call.
const PROMISE_OUTCOMES = ["reject", "error", "bothEventFirst", "bothPromiseFirst", "accept"];
// Outcomes for a promise-less call: error event, accept, or never settle.
const NO_PROMISE_OUTCOMES = ["error", "accept", "none"];

// One round: optional setup for the next call, one activation, one outcome
// that targets that call, then an optional browser exit.
const round = fc.oneof(
  fc.record({
    setup: fc.constant("normal"),
    outcome: fc.constantFrom(...PROMISE_OUTCOMES),
    browserExit: fc.boolean(),
  }),
  fc.record({
    setup: fc.constant("noPromise"),
    outcome: fc.constantFrom(...NO_PROMISE_OUTCOMES),
    browserExit: fc.boolean(),
  }),
  fc.record({ setup: fc.constant("throw"), outcome: fc.constant("none"), browserExit: fc.boolean() })
);

const docOptions = fc.record({
  mode: fc.constantFrom("standard", "webkit"),
  fireBoth: fc.boolean(),
  fullscreen: fc.boolean(),
});

// Applies the round's outcome to the latest call. Returns true when this
// round must add one announcement (a failed enter request, R4.3).
function applyOutcome(fs, r, kind) {
  switch (r.outcome) {
    case "reject":
      assert.equal(fs.rejectPendingPromise(), true);
      return kind === "enter";
    case "error":
      assert.equal(fs.errorPending(), true);
      return kind === "enter";
    case "bothEventFirst":
      assert.equal(fs.rejectPendingBoth({ eventFirst: true }), true);
      return kind === "enter";
    case "bothPromiseFirst":
      assert.equal(fs.rejectPendingBoth({ eventFirst: false }), true);
      return kind === "enter";
    case "accept":
      assert.equal(fs.acceptPending(), true);
      return false;
    default:
      return false; // "none": a throw, or a promise-less call left unsettled
  }
}

// Clicks a button and checks it made exactly one fresh API call (not pending).
function activateFresh(fs, button) {
  const before = fs.calls.length;
  button.dispatch("click");
  assert.equal(fs.calls.length, before + 1, "activation after an outcome must make a fresh call");
  return fs.calls[fs.calls.length - 1];
}

test("Property 3: failed, throwing, or promise-less requests end the Pending_Request and announce once per failed enter", async () => {
  await fc.assert(
    fc.asyncProperty(docOptions, fc.array(round, { minLength: 1, maxLength: 25 }), async (opts, rounds) => {
      const fs = makeFullscreenDoc(opts);
      const announcer = makeAnnouncer();
      const toggle = createFullscreenToggle({ doc: fs.doc, announce: announcer.announce });
      const button = toggle.createButton();
      let expected = 0;

      for (const r of rounds) {
        if (r.setup === "throw") fs.throwOnNextCall();
        if (r.setup === "noPromise") fs.noPromiseOnNextCall();

        const wasOn = fs.isFullscreen();
        const rec = activateFresh(fs, button);
        assert.equal(rec.kind, wasOn ? "exit" : "enter");
        assert.equal(rec.threw, r.setup === "throw");

        if (applyOutcome(fs, r, rec.kind)) expected += 1;
        await fs.flush();

        // A failed or thrown request leaves the state as it was, and the button shows it.
        if (r.outcome !== "accept") assert.equal(fs.isFullscreen(), wasOn);
        assert.equal(button.getAttribute("aria-pressed"), String(fs.isFullscreen()));

        if (r.browserExit) fs.browserExit();
        await fs.flush();

        assert.equal(announcer.count(FULLSCREEN_UNAVAILABLE_TEXT), expected);
        assert.equal(announcer.texts.length, expected, "no other text is announced");
      }

      // The last outcome also ended the Pending_Request.
      activateFresh(fs, button);
      toggle.destroy();
    }),
    { numRuns: 200 }
  );
});
