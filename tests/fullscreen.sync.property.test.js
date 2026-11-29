import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { createFullscreenToggle, FULLSCREEN_LABEL } from "../src/os/fullscreen.js";
import { makeFullscreenDoc, makeAnnouncer } from "./fakeFullscreen.js";

// Feature: hallowin-fullscreen-toggle, Property 1: Every mounted button mirrors the Fullscreen_State after each event
// **Validates: Requirements 1.4, 1.5, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 4.4, 8.5**

const STEP_KINDS = [
  "mountControlsButton",
  "mountTrayButton",
  "releaseRandomButton",
  "activateRandomButton",
  "acceptPending",
  "rejectPendingPromise",
  "errorPending",
  "rejectPendingBoth",
  "browserExit",
  "throwOnNextCall",
  "noPromiseOnNextCall",
  "advance",
];

// One timeline step: what happens, which button it picks, and the event order
// for rejectPendingBoth.
const stepArb = fc.record({
  kind: fc.constantFrom(...STEP_KINDS),
  pick: fc.nat({ max: 50 }),
  eventFirst: fc.boolean(),
});

// Fake document setup: prefixed or standard members, double events, start state.
const setupArb = fc.record({
  mode: fc.constantFrom("standard", "webkit"),
  fireBoth: fc.boolean(),
  fullscreen: fc.boolean(),
});

// Attributes a released button must keep forever.
function snapshot(button) {
  return {
    pressed: button.getAttribute("aria-pressed"),
    label: button.getAttribute("aria-label"),
    text: button.textContent,
    hidden: button.hidden,
  };
}

// Runs one timeline step against the toggle and the fake browser.
async function runStep(step, ctx) {
  const { fs, toggle, mounted, released } = ctx;
  switch (step.kind) {
    case "mountControlsButton":
      mounted.push(toggle.createButton({ className: "control-button fullscreen-toggle" }));
      break;
    case "mountTrayButton":
      mounted.push(toggle.createButton({ className: "taskbar__btn taskbar__fullscreen", doc: fs.doc }));
      break;
    case "releaseRandomButton": {
      if (mounted.length === 0) break;
      const [button] = mounted.splice(step.pick % mounted.length, 1);
      toggle.releaseButton(button);
      released.push({ button, before: snapshot(button) });
      break;
    }
    case "activateRandomButton":
      if (mounted.length === 0) break;
      mounted[step.pick % mounted.length].dispatch("click");
      break;
    case "acceptPending":
      fs.acceptPending();
      break;
    case "rejectPendingPromise":
      fs.rejectPendingPromise();
      break;
    case "errorPending":
      fs.errorPending();
      break;
    case "rejectPendingBoth":
      fs.rejectPendingBoth({ eventFirst: step.eventFirst });
      break;
    case "browserExit":
      fs.browserExit(); // no-op when not in full screen
      break;
    case "throwOnNextCall":
      fs.throwOnNextCall();
      break;
    case "noPromiseOnNextCall":
      fs.noPromiseOnNextCall();
      break;
    case "advance":
      await fs.flush();
      break;
  }
}

// The Property 1 invariant, checked after every step.
function checkInvariant(ctx, where) {
  const { fs, toggle, mounted, released } = ctx;
  const on = fs.isFullscreen();
  assert.equal(toggle.isFullscreen(), on, `${where}: toggle state`);
  assert.deepEqual(toggle.getButtons().length, mounted.length, `${where}: mounted count`);
  for (const button of mounted) {
    assert.equal(button.getAttribute("aria-pressed"), String(on), `${where}: aria-pressed`);
    assert.equal(button.textContent, on ? "Full screen: On" : "Full screen: Off", `${where}: text`);
    assert.equal(button.getAttribute("aria-label"), FULLSCREEN_LABEL, `${where}: aria-label`);
    assert.equal(button.hidden, false, `${where}: hidden on a supported doc`);
  }
  for (const { button, before } of released) {
    assert.deepEqual(snapshot(button), before, `${where}: released button changed`);
  }
  assert.equal(fs.fullscreenListenerCount() > 0, mounted.length > 0, `${where}: listener count`);
}

test("Property 1: every mounted button mirrors the Fullscreen_State after each event", async () => {
  await fc.assert(
    fc.asyncProperty(setupArb, fc.array(stepArb, { minLength: 1, maxLength: 40 }), async (setup, steps) => {
      const fs = makeFullscreenDoc(setup);
      const announcer = makeAnnouncer();
      const toggle = createFullscreenToggle({ doc: fs.doc, announce: announcer.announce });
      const ctx = { fs, toggle, mounted: [], released: [] };

      checkInvariant(ctx, "start");
      for (const [i, step] of steps.entries()) {
        await runStep(step, ctx); // a throwing step fails the property
        checkInvariant(ctx, `step ${i} (${step.kind})`);
      }
      // Late promise handlers must not break the invariant either.
      await fs.flush();
      checkInvariant(ctx, "after final flush");

      toggle.destroy();
      assert.equal(fs.fullscreenListenerCount(), 0, "destroy releases every listener");
    }),
    { numRuns: 200 }
  );
});
