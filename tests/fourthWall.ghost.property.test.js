// Feature: hallowin-fourth-wall, Property 4: The Ghost_Cursor never opens a window after player input in its attempt
// **Validates: Requirements 6.8, 6.9, 6.10, 6.11, 6.12**
//
// Random timelines at Chapter_Level 4 or more are replayed on the shared
// harness (real Fourth_Wall, real Scare_Gate, fake DOM and timers): time
// advances near the 20000 / 2000 / 500 / 1000 ms edges, Player_Input of every
// kind, Code_Box keystrokes, Calm_Mode, visibility, Desktop_Dialog and
// Ending_Sequence changes (opens may miss their notification), Reduced_Motion,
// and Explorer open / close. The test splits the recorded ghost starts, ends,
// and openFile calls into Ghost_Attempts and checks:
//   - an attempt with a Player_Input, Calm_Mode on, a hidden page, a notified
//     block, or a destroy ends in that same call and never opens note.txt,
//     saves ghostCursor, or fires onGhostCursorOpened;
//   - no openFile happens while a block (even a missed one), Calm_Mode, or a
//     hidden page holds;
//   - at most two attempts are cancelled per Desktop and at most one completes;
//     no attempt starts after a completion or after the second cancel, and a
//     retry needs a new full Ghost_Idle_Time.
//
// Missed notifications are generated only for a block turning on (the Desktop
// always reports a close). A missed open is caught by the next attempt timer,
// so for it the check is "no openFile while blocked".
import test from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { createFourthWallHarness, START_MS } from "./fourthWallHarness.js";
import { PLAYER_INPUT_EVENTS } from "../src/os/fourthWall.js";
import { GHOST_IDLE_MS } from "../src/game/fourthWallRules.js";

// ---- generators ------------------------------------------------------------

const configArb = fc.record({
  level: fc.integer({ min: 4, max: 6 }),
  // Mostly off at the start, so attempts can begin.
  calm: fc.constantFrom(false, false, false, true),
  hidden: fc.constantFrom(false, false, false, true),
  reducedMotion: fc.boolean(),
  explorer: fc.boolean(),
  glitchShown: fc.boolean(),
  random: fc.integer({ min: 0, max: 999 }).map((n) => n / 1000),
});

// Time steps on the idle (20000), drift (2000), pause (500), and reduced wait
// (1000) edges, plus any value.
const advanceMsArb = fc.oneof(
  {
    weight: 3,
    arbitrary: fc.constantFrom(
      0, 1, 499, 500, 501, 999, 1000, 1001, 1999, 2000, 2001,
      2499, 2500, 2501, 19999, 20000, 20001,
    ),
  },
  { weight: 2, arbitrary: fc.integer({ min: 0, max: 3000 }) },
  { weight: 2, arbitrary: fc.integer({ min: 0, max: 25000 }) },
);

const eventArb = fc.oneof(
  { weight: 2, arbitrary: fc.record({ type: fc.constant("input"), kind: fc.constantFrom(...PLAYER_INPUT_EVENTS) }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("keystroke"), dispatch: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("calm"), on: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("dialogOpen"), notify: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("dialogClose") }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("endingStart"), notify: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("endingEnd") }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("visibility"), hidden: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("reducedMotion"), on: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("explorer"), open: fc.boolean() }) },
  { weight: 8, arbitrary: fc.record({ type: fc.constant("advance"), ms: advanceMsArb }) },
  // A full Ghost_Idle_Time plus a step into the drift, pause, or reduced wait.
  {
    weight: 4,
    arbitrary: fc.record({
      type: fc.constant("advance"),
      ms: fc.constantFrom(0, 1, 500, 1000, 1999, 2000, 2499).map((d) => GHOST_IDLE_MS + d),
    }),
  },
);

// Two events in a row: a full Ghost_Idle_Time plus a step, then a Player_Input,
// so inputs often land inside an attempt (drift, pause, or reduced wait).
const idleThenInputArb = fc
  .record({
    ms: fc.constantFrom(1, 499, 500, 999, 1000, 1999, 2000, 2499).map((d) => GHOST_IDLE_MS + d),
    kind: fc.constantFrom(...PLAYER_INPUT_EVENTS),
  })
  .map(({ ms, kind }) => [{ type: "advance", ms }, { type: "input", kind }]);

const stepArb = fc.oneof(
  { weight: 8, arbitrary: eventArb.map((e) => [e]) },
  { weight: 1, arbitrary: idleThenInputArb },
);

const timelineArb = fc.array(stepArb, { minLength: 1, maxLength: 50 }).map((steps) => steps.flat());

// ---- replay ------------------------------------------------------------------

// Applies one event to the harness and the model. Returns the reason the
// active Ghost_Attempt must end in this call, or null.
function apply(h, model, event) {
  switch (event.type) {
    case "input":
      h.input(event.kind);
      return "input";
    case "keystroke":
      h.keystroke({ dispatch: event.dispatch });
      return event.dispatch ? "input" : null;
    case "calm":
      model.calm = event.on;
      h.setCalm(event.on);
      return event.on ? "calm" : null;
    case "dialogOpen":
      model.dialogOpen = true;
      h.setDialogOpen(true, { notify: event.notify });
      return event.notify ? "dialog" : null;
    case "dialogClose":
      model.dialogOpen = false;
      h.setDialogOpen(false);
      return null;
    case "endingStart":
      model.endingActive = true;
      h.setEndingActive(true, { notify: event.notify });
      return event.notify ? "ending" : null;
    case "endingEnd":
      model.endingActive = false;
      h.setEndingActive(false);
      return null;
    case "visibility":
      model.hidden = event.hidden;
      if (event.hidden) h.hide();
      else h.show();
      return event.hidden ? "hidden" : null;
    case "reducedMotion":
      h.setReducedMotion(event.on);
      return null;
    case "explorer":
      if (event.open) h.openExplorer();
      else h.closeExplorer();
      return null;
    case "advance":
      h.advance(event.ms);
      return null;
    default:
      throw new Error(`unknown event ${event.type}`);
  }
}

// Splits the ghost records into Ghost_Attempts as they arrive.
function createTracker(h, model) {
  const attempts = []; // { start, end, open, taint }
  let seenStarts = 0;
  let seenEnds = 0;
  let seenOpens = 0;

  const active = () => {
    const last = attempts.at(-1);
    return last && !last.end ? last : null;
  };

  function sync(where) {
    const starts = h.startsOf("ghostCursor").slice(seenStarts).map((r) => ["start", r]);
    const ends = h.endsOf("ghostCursor").slice(seenEnds).map((r) => ["end", r]);
    const opens = h.records.opens.slice(seenOpens).map((r) => ["open", r]);
    seenStarts += starts.length;
    seenEnds += ends.length;
    seenOpens += opens.length;
    const fresh = [...starts, ...ends, ...opens].sort((a, b) => a[1].seq - b[1].seq);

    for (const [kind, rec] of fresh) {
      if (kind === "start") {
        assert.equal(active(), null, `one attempt at a time: ${where}`);
        attempts.push({ start: rec, end: null, open: null, taint: null });
      } else if (kind === "end") {
        const a = active();
        assert.ok(a, `an end belongs to an attempt: ${where}`);
        assert.equal(rec.el, a.start.el, `the attempt's own element ends: ${where}`);
        a.end = rec;
      } else {
        const a = attempts.at(-1);
        assert.ok(a && a.end && !a.open, `an open follows one ended attempt: ${where}`);
        assert.equal(a.taint, null, `no open for a cancelled attempt: ${where}`);
        assert.equal(rec.fileId, "note.txt");
        assert.equal(rec.ghostPresent, false, `element removed before openFile: ${where}`);
        // Flags do not change during an advance, so the model holds at rec.t.
        assert.equal(model.calm, false, `no open under Calm_Mode: ${where}`);
        assert.equal(model.hidden, false, `no open while hidden: ${where}`);
        assert.equal(model.dialogOpen, false, `no open with a Desktop_Dialog open: ${where}`);
        assert.equal(model.endingActive, false, `no open in an Ending_Sequence: ${where}`);
        a.open = rec;
      }
    }
  }

  // The attempt active before the call must end inside it and open nothing.
  function expectCancelled(a, reason, where) {
    assert.ok(a.end, `${reason} ends the attempt in the same call: ${where}`);
    assert.equal(a.end.t, h.now(), `${reason} ends it at once: ${where}`);
    assert.equal(a.start.el.parentNode, null, `${reason} removes the element: ${where}`);
    assert.equal(a.open, null, `${reason}: no open: ${where}`);
    a.taint = reason;
  }

  return { attempts, active, sync, expectCancelled };
}

// ---- property ----------------------------------------------------------------

test("Property 4: the Ghost_Cursor never opens a window after player input in its attempt", () => {
  const seen = { completed: 0, cancelled: 0, secondCancel: 0 };

  fc.assert(
    fc.property(configArb, timelineArb, (config, events) => {
      const h = createFourthWallHarness({
        level: config.level,
        calm: config.calm,
        hidden: config.hidden,
        reducedMotion: config.reducedMotion,
        explorer: config.explorer,
        random: () => config.random,
        stored: { shownScareIds: config.glitchShown ? ["fileGlitch"] : [] },
      });
      try {
        const model = {
          calm: config.calm,
          hidden: config.hidden,
          dialogOpen: false,
          endingActive: false,
        };
        const tracker = createTracker(h, model);
        tracker.sync("install");

        events.forEach((event, i) => {
          const where = `event ${i} ${JSON.stringify(event)} at t=${h.now() - START_MS}`;
          const before = tracker.active();
          const reason = apply(h, model, event);
          tracker.sync(where);
          if (before && reason) {
            tracker.expectCancelled(before, reason, where);
            if (reason === "input") {
              // R6.8: removed inside the input handler, before it returned.
              assert.ok(before.end.seq < h.records.inputs.at(-1).seq, `ended in the handler: ${where}`);
            }
          }
        });

        // R6.9: destroying the Fourth_Wall ends the attempt; nothing opens later.
        const last = tracker.active();
        const opensBefore = h.records.opens.length;
        h.fw.destroy();
        tracker.sync("destroy");
        if (last) tracker.expectCancelled(last, "destroy", "destroy");
        h.advance(GHOST_IDLE_MS + 5000);
        tracker.sync("after destroy");
        assert.equal(h.records.opens.length, opensBefore, "no open after destroy");

        const { attempts } = tracker;
        const completed = attempts.filter((a) => a.open);
        const cancelled = attempts.filter((a) => a.end && !a.open);

        // R6.10, R6.12: at most two cancels; at most one completion per save.
        assert.ok(cancelled.length <= 2, `at most two cancelled attempts, got ${cancelled.length}`);
        assert.ok(completed.length <= 1, `at most one completed attempt, got ${completed.length}`);
        attempts.forEach((a, i) => {
          assert.ok(a.end, `attempt ${i} ended`);
          if (i === 0) return;
          const prev = attempts[i - 1];
          assert.equal(prev.open, null, `no attempt after a completed one (attempt ${i})`);
          // R6.11: a retry only after a new full Ghost_Idle_Time since the
          // cancel and since every earlier Player_Input.
          const lastInput = h.records.inputs.filter((r) => r.seq < a.start.seq).at(-1);
          const from = Math.max(prev.end.t, lastInput ? lastInput.t : -Infinity);
          assert.ok(a.start.t - from >= GHOST_IDLE_MS, `retry ${i} after a full idle`);
        });

        // R6.10: a cancelled attempt saves nothing and fires no hook; the one
        // completed attempt saves ghostCursor once and fires the hook once.
        const ghostSaves = h
          .savesWith("shownScareIds")
          .filter((s) => s.patch.shownScareIds.includes("ghostCursor"));
        const hooks = h.hooksOf("onGhostCursorOpened");
        assert.equal(ghostSaves.length, completed.length, "one ghostCursor save per completed attempt");
        assert.equal(hooks.length, completed.length, "one hook per completed attempt");
        for (const rec of [...ghostSaves, ...hooks]) {
          const owner = attempts.filter((a) => a.start.seq < rec.seq).at(-1);
          assert.ok(owner && owner.open && owner.taint === null, "save and hook belong to a completed attempt");
          assert.ok(rec.seq > owner.open.seq && rec.t === owner.open.t, "save and hook follow its open");
        }

        seen.completed += completed.length;
        seen.cancelled += cancelled.length;
        if (cancelled.length === 2) seen.secondCancel += 1;
      } finally {
        h.cleanup();
      }
    }),
    { numRuns: 200 },
  );

  // The generators reach completions, cancels, and the two-cancel limit.
  assert.ok(seen.completed > 0, "some attempt completed");
  assert.ok(seen.cancelled > 0, "some attempt was cancelled");
  assert.ok(seen.secondCancel > 0, "some run reached two cancels");
});
