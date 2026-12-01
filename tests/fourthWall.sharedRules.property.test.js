// Feature: hallowin-fourth-wall, Property 1: No scare starts under any blocking condition
// **Validates: Requirements 1.2, 1.3, 1.4, 1.5, 1.6**
//
// Random timelines of Player_Input, keystrokes, Calm_Mode changes, Desktop_Dialog
// opens and closes, Ending_Sequence starts and ends, visibility changes,
// Chapter_Level changes, and time advances are replayed on the shared harness
// (real Fourth_Wall, real Scare_Gate, fake DOM and timers). A small model tracks
// the blocking state. Every effect start the harness records must happen while
// Calm_Mode is off, isTyping() is false, no Desktop_Dialog is open, and no
// Ending_Sequence is active, and its `state` snapshot must equal the model.
import test from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { createFourthWallHarness, START_MS, EFFECT_NAMES } from "./fourthWallHarness.js";
import { TYPING_WINDOW_MS } from "../src/game/scares.js";
import { PLAYER_INPUT_EVENTS } from "../src/os/fourthWall.js";

const HOUR_MS = 3600 * 1000;

// ---- generators ------------------------------------------------------------

// Initial harness setup: clock start, Chapter_Level, flags, Explorer, random.
const configArb = fc.record({
  startOffset: fc.integer({ min: 0, max: 23 }).map((h) => h * HOUR_MS),
  level: fc.integer({ min: 0, max: 6 }),
  calm: fc.boolean(),
  hidden: fc.boolean(),
  reducedMotion: fc.boolean(),
  explorer: fc.boolean(),
  random: fc.integer({ min: 0, max: 999 }).map((n) => n / 1000),
});

// Time steps near the idle, glitch, typing, and ghost boundaries, plus any value.
const advanceMsArb = fc.oneof(
  fc.constantFrom(0, 1, 399, 400, 500, 2000, 2500, 2999, 3000, 3001, 19999, 20000),
  fc.integer({ min: 0, max: 4000 }),
  fc.integer({ min: 0, max: 25000 }),
);

const eventArb = fc.oneof(
  { weight: 2, arbitrary: fc.record({ type: fc.constant("input"), kind: fc.constantFrom(...PLAYER_INPUT_EVENTS) }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constant("keystroke"), dispatch: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("calm"), on: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("dialogOpen") }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("dialogClose") }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("endingStart") }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("endingEnd") }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constant("visibility"), hidden: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("levelChange"), level: fc.integer({ min: 0, max: 6 }) }) },
  { weight: 5, arbitrary: fc.record({ type: fc.constant("advance"), ms: advanceMsArb }) },
);

const timelineArb = fc.array(eventArb, { minLength: 1, maxLength: 40 });

// ---- model -----------------------------------------------------------------

function createModel(config) {
  return {
    calm: config.calm,
    hidden: config.hidden,
    level: config.level,
    reducedMotion: config.reducedMotion,
    dialogOpen: false,
    endingActive: false,
    lastKeystrokeAt: null,
  };
}

// isTyping() of the real gate: true for k <= t < k + TYPING_WINDOW_MS.
function modelTyping(model, t) {
  return model.lastKeystrokeAt !== null && t - model.lastKeystrokeAt < TYPING_WINDOW_MS;
}

// The blocking state the model expects at time t (same shape as start.state).
function modelState(model, t) {
  return {
    calm: model.calm,
    typing: modelTyping(model, t),
    dialogOpen: model.dialogOpen,
    endingActive: model.endingActive,
    blocked: model.dialogOpen || model.endingActive,
    hidden: model.hidden,
    level: model.level,
    reducedMotion: model.reducedMotion,
  };
}

// Applies one event to the harness and to the model.
function apply(h, model, event) {
  switch (event.type) {
    case "input":
      h.input(event.kind);
      break;
    case "keystroke":
      model.lastKeystrokeAt = h.now();
      h.keystroke({ dispatch: event.dispatch });
      break;
    case "calm":
      model.calm = event.on;
      h.setCalm(event.on);
      break;
    case "dialogOpen":
      model.dialogOpen = true;
      h.setDialogOpen(true);
      break;
    case "dialogClose":
      model.dialogOpen = false;
      h.setDialogOpen(false);
      break;
    case "endingStart":
      model.endingActive = true;
      h.setEndingActive(true);
      break;
    case "endingEnd":
      model.endingActive = false;
      h.setEndingActive(false);
      break;
    case "visibility":
      model.hidden = event.hidden;
      if (event.hidden) h.hide();
      else h.show();
      break;
    case "levelChange":
      model.level = event.level;
      h.setLevel(event.level);
      break;
    case "advance":
      h.advance(event.ms);
      break;
    default:
      throw new Error(`unknown event ${event.type}`);
  }
}

// ---- property ----------------------------------------------------------------

test("Property 1: no Fourth_Wall_Scare starts under any blocking condition", () => {
  const seen = Object.fromEntries(EFFECT_NAMES.map((name) => [name, 0]));

  fc.assert(
    fc.property(configArb, timelineArb, (config, events) => {
      const h = createFourthWallHarness({
        start: START_MS + config.startOffset,
        level: config.level,
        calm: config.calm,
        hidden: config.hidden,
        reducedMotion: config.reducedMotion,
        explorer: config.explorer,
        random: () => config.random,
      });
      try {
        const model = createModel(config);
        let checked = 0;

        // Checks every start recorded since the last check against the model.
        const checkStarts = (event) => {
          const fresh = h.records.starts.slice(checked);
          checked = h.records.starts.length;
          for (const start of fresh) {
            const expected = modelState(model, start.t);
            const where = `${start.name} at t=${start.t} after ${JSON.stringify(event)}`;
            assert.deepEqual(start.state, expected, `state snapshot matches the model: ${where}`);
            assert.equal(expected.calm, false, `no start under Calm_Mode (R1.2): ${where}`);
            assert.equal(expected.typing, false, `no start while typing (R1.3): ${where}`);
            assert.equal(expected.dialogOpen, false, `no start with a Desktop_Dialog open (R1.4): ${where}`);
            assert.equal(expected.endingActive, false, `no start in an Ending_Sequence (R1.5): ${where}`);
            seen[start.name] += 1;
          }
        };

        checkStarts({ type: "install" });
        for (const event of events) {
          apply(h, model, event);
          checkStarts(event);
        }

        // R1.6: a dropped start records nothing, so every fileGlitch record
        // belongs to an observed fileGlitch start.
        const glitchSaves = h
          .savesWith("shownScareIds")
          .filter((s) => s.patch.shownScareIds.includes("fileGlitch"));
        assert.equal(glitchSaves.length, h.startsOf("fileGlitch").length, "fileGlitch recorded only for a start");
        const ghostSaves = h
          .savesWith("shownScareIds")
          .filter((s) => s.patch.shownScareIds.includes("ghostCursor"));
        assert.ok(ghostSaves.length <= h.startsOf("ghostCursor").length, "ghostCursor recorded only after a start");
      } finally {
        h.cleanup();
      }
    }),
    { numRuns: 200 },
  );

  // The generators reach every effect, so the property is not vacuous.
  for (const name of EFFECT_NAMES) assert.ok(seen[name] > 0, `${name} started in at least one run`);
});
