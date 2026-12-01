// Feature: hallowin-fourth-wall, Property 3: The tab title equals the Original_Title while visible
// **Validates: Requirements 2.3, 2.6, 2.7, 2.11**
//
// Random timelines of visibility changes, Chapter_Level changes, Calm_Mode
// changes, destroy (a reload) and "Reset game", plus page title writes,
// keystrokes, block changes, and time advances, are replayed on the shared
// harness (real Fourth_Wall, real Scare_Gate, fake DOM and timers). The model
// keeps the title the page itself last set (the Original_Title). After every
// event that leaves the page visible, after every destroy, and after Calm_Mode
// turns on, the document title must equal that title.
import test from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { createFourthWallHarness } from "./fourthWallHarness.js";
import { COME_BACK_TITLE } from "../src/game/fourthWallRules.js";

// ---- generators ------------------------------------------------------------

// Page titles the game itself may set (never the Come_Back_Title).
const pageTitleArb = fc.oneof(
  fc.constantFrom("HalloWin", "HalloWin - Explorer", "", " "),
  fc.string({ maxLength: 12 }),
).filter((s) => s !== COME_BACK_TITLE);

const configArb = fc.record({
  level: fc.integer({ min: 0, max: 6 }),
  calm: fc.boolean(),
  hidden: fc.boolean(),
  title: pageTitleArb,
});

const eventArb = fc.oneof(
  { weight: 5, arbitrary: fc.record({ type: fc.constant("visibility"), hidden: fc.boolean() }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constant("levelChange"), level: fc.integer({ min: 0, max: 6 }) }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constant("calm"), on: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("destroy") }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("reset") }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("setTitle"), title: pageTitleArb }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("keystroke") }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("block"), on: fc.boolean() }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constant("advance"), ms: fc.integer({ min: 0, max: 4000 }) }) },
);

const timelineArb = fc.array(eventArb, { minLength: 1, maxLength: 40 });

// ---- replay ----------------------------------------------------------------

// Applies one event to the harness and the model. Returns true when the event
// destroyed the Fourth_Wall (destroy or "Reset game").
function apply(h, model, event) {
  switch (event.type) {
    case "visibility":
      model.hidden = event.hidden;
      if (event.hidden) h.hide();
      else h.show();
      return false;
    case "levelChange":
      h.setLevel(event.level);
      return false;
    case "calm":
      h.setCalm(event.on);
      return false;
    case "destroy":
      h.reload();
      return true;
    case "reset":
      h.resetGame();
      return true;
    case "setTitle":
      // The page writes its own title only while visible, where the title is
      // already the Original_Title, so the model follows the new value.
      if (model.hidden) return false;
      model.title = String(event.title);
      h.doc.title = event.title;
      return false;
    case "keystroke":
      h.keystroke();
      return false;
    case "block":
      h.setDialogOpen(event.on);
      return false;
    case "advance":
      h.advance(event.ms);
      return false;
    default:
      throw new Error(`unknown event ${event.type}`);
  }
}

// ---- property ----------------------------------------------------------------

test("Property 3: the tab title equals the Original_Title while visible", () => {
  const seen = { changed: 0, visibleRestore: 0, calmRestore: 0, destroyRestore: 0 };

  fc.assert(
    fc.property(configArb, timelineArb, (config, events) => {
      const h = createFourthWallHarness({
        level: config.level,
        calm: config.calm,
        hidden: config.hidden,
        title: config.title,
      });
      try {
        const model = { hidden: config.hidden, title: config.title };
        const expectTitle = (why, event) => {
          assert.equal(h.doc.title, model.title, `${why} after ${JSON.stringify(event)}`);
        };

        if (!model.hidden) expectTitle("visible at install (R2.11)", { type: "install" });
        for (const event of events) {
          const comeBackBefore = h.doc.title === COME_BACK_TITLE;
          const destroyed = apply(h, model, event);

          if (destroyed) expectTitle("title restored on destroy (R2.7)", event);
          if (event.type === "calm" && event.on) expectTitle("title restored when Calm_Mode turns on (R2.6)", event);
          if (event.type === "visibility" && !event.hidden) expectTitle("title restored on the visible event (R2.3)", event);
          if (!model.hidden) expectTitle("visible page shows the Original_Title (R2.11)", event);

          // Coverage counters: a restore actually happened for this cause.
          if (comeBackBefore && h.doc.title !== COME_BACK_TITLE) {
            if (destroyed) seen.destroyRestore += 1;
            else if (event.type === "calm") seen.calmRestore += 1;
            else if (event.type === "visibility") seen.visibleRestore += 1;
          }
        }

        // A final destroy restores the title even on a hidden page (R2.7).
        h.fw.destroy();
        expectTitle("title restored on the final destroy (R2.7)", { type: "finalDestroy" });
        if (h.startsOf("tabTitle").length > 0) seen.changed += 1;
      } finally {
        h.cleanup();
      }
    }),
    { numRuns: 200 },
  );

  // The generators reach every restore path, so the property is not vacuous.
  for (const [name, count] of Object.entries(seen)) assert.ok(count > 0, `${name} happened in at least one run`);
});
