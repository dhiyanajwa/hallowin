import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { createScareGate, TYPING_WINDOW_MS } from "../src/game/scares.js";
import { runTimeline } from "./questSim.js";

// Feature: hallowin-phase3-quest-notifications, Property 9: For any event timeline, running the full notifier loop twice, once with a gate whose isCalmMode() is true and once with false, produces identical show logs. Running the same timeline twice with the same settings also produces identical logs.
// **Validates: Requirements 3.8, 5.10, 12.2**

// Engine events. Quest triggers get the most weight; holds, closes and
// unknown events are mixed in at a lower weight.
const eventArb = fc.oneof(
  { weight: 4, arbitrary: fc.constant({ type: "desktopShown" }) },
  { weight: 4, arbitrary: fc.constant({ type: "appOpened", appId: "explorer" }) },
  { weight: 1, arbitrary: fc.constantFrom({ type: "appOpened", appId: "notes" }, { type: "appOpened", appId: "recycle" }) },
  { weight: 3, arbitrary: fc.constant({ type: "diaryOpenedAfterSolve" }) },
  { weight: 1, arbitrary: fc.constantFrom({ type: "dialogOpened" }, { type: "dialogClosed" }) },
  { weight: 1, arbitrary: fc.constantFrom({ type: "wallpaperShown" }, { type: "wallpaperClosed" }) },
  { weight: 1, arbitrary: fc.constantFrom({ type: "visibility", hidden: true }, { type: "visibility", hidden: false }) },
  { weight: 1, arbitrary: fc.constant({ type: "toastClosed" }) },
  { weight: 1, arbitrary: fc.constantFrom({ type: "mystery" }, null, { type: "appOpened" }) },
);

// A burst of keystrokes, each a short gap after the previous one.
const burstArb = fc.array(fc.integer({ min: 0, max: 1500 }), { maxLength: 5 });

// Mostly short pauses, some long ones so idle reminders and auto-dismiss run.
const gapArb = fc.oneof(
  { weight: 4, arbitrary: fc.integer({ min: 0, max: 12_000 }) },
  { weight: 1, arbitrary: fc.integer({ min: 12_000, max: 70_000 }) },
);

// One segment: keystrokes, an event (inside or just outside the Typing_Window),
// more keystrokes, a pause. `calm` is a mid-run Calm_Mode setting (or none);
// `complete` flips chapter1Complete on; `reload` reloads before the event.
const segmentArb = fc.record({
  before: burstArb,
  lead: fc.integer({ min: 0, max: TYPING_WINDOW_MS + 500 }),
  event: eventArb,
  after: burstArb,
  gap: gapArb,
  calm: fc.option(fc.boolean(), { freq: 3 }),
  complete: fc.integer({ min: 0, max: 5 }).map((n) => n === 0),
  reload: fc.integer({ min: 0, max: 7 }).map((n) => n === 0),
});

const scenarioArb = fc.record({
  initialCalm: fc.boolean(),
  segments: fc.array(segmentArb, { minLength: 1, maxLength: 12 }),
});

// Calm value an entry carries in each run variant:
//   mixed  the generated values (mid-run toggles)
//   on     Calm_Mode on from install, every setting true
//   off    every setting false (same entries as "on", so traces align)
//   none   Calm_Mode never touched: no calm entries at all
function calmValue(mode, generated) {
  if (generated === null || mode === "none") return undefined;
  if (mode === "on") return true;
  if (mode === "off") return false;
  return generated;
}

function initialCalm(mode, scenario) {
  if (mode === "on") return true;
  if (mode === "mixed") return scenario.initialCalm;
  return false;
}

// Builds the questSim timeline and options for one variant. A Calm_Mode change
// sets the gate's isCalmMode() and the session progress calmMode together, as
// the game does, so an engine that read progress.calmMode would also differ.
function build(scenario, mode) {
  const timeline = [];
  for (const seg of scenario.segments) {
    for (const dt of seg.before) timeline.push({ dt, keystroke: true });
    const entry = { dt: seg.lead, event: seg.event };
    const calm = calmValue(mode, seg.calm);
    const progress = {};
    if (seg.complete) progress.chapter1Complete = true;
    if (calm !== undefined) {
      entry.calm = calm;
      progress.calmMode = calm;
    }
    if (Object.keys(progress).length > 0) entry.progress = progress;
    if (seg.reload) entry.reload = true;
    timeline.push(entry);
    for (const dt of seg.after) timeline.push({ dt, keystroke: true });
    timeline.push({ dt: seg.gap });
  }
  // Let pending shows, closes and reminders happen.
  timeline.push({ dt: 20_000 });
  const calm = initialCalm(mode, scenario);
  return { timeline, options: { calm, progress: { calmMode: calm } } };
}

function run(scenario, mode, extra = {}) {
  const { timeline, options } = build(scenario, mode);
  return runTimeline(timeline, { ...options, ...extra });
}

// --- normalization ---
// The harness records Calm_Mode in three places, all set by the test itself:
// the trace `input` (the timeline entry), the progress copies (calmMode), and
// the saved JSON (calmMode). These are the setting, not quest behavior, so
// they are removed before comparing variants. Nothing else is touched.

function withoutCalm(progress) {
  const { calmMode, ...rest } = progress;
  return rest;
}

// A calm-only entry adds a "set" trace entry (no step), which shifts `seq` in
// variants that have calm entries but not in "none". Renumber seq to count
// only non-"set" entries so step order can still be compared exactly.
function seqMap(trace) {
  const map = [];
  let n = 0;
  for (const e of trace) {
    map.push(n);
    if (e.kind !== "set") n += 1;
  }
  return map;
}

function reseq(records, map) {
  return records.map((r) => ({ ...r, seq: map[r.seq] }));
}

function normSaves(saves, map) {
  return saves.map((s) => ({ t: s.t, seq: map[s.seq], save: withoutCalm(JSON.parse(s.json)) }));
}

function normTrace(trace) {
  return trace.map((e) => ({
    t: e.t,
    kind: e.kind,
    typing: e.typing,
    showId: e.showId,
    closedId: e.closedId,
    state: e.state,
    progress: withoutCalm(e.progress),
  }));
}

// Quest behavior visible from outside: shows/closes, queue, saves, end state.
function behavior(result) {
  const map = seqMap(result.trace);
  return {
    log: reseq(result.log, map),
    enqueues: reseq(result.enqueues, map),
    drops: reseq(result.drops, map),
    saves: normSaves(result.saves, map),
    state: result.state,
    progress: withoutCalm(result.progress),
    end: result.end,
  };
}

// A gate that wrongly holds toasts through canFire() (which consults Calm_Mode)
// instead of isTyping(). Used only to check that this test can see a difference.
function calmConsultingGate(opts) {
  const gate = createScareGate(opts);
  return { noteKeystroke: () => gate.noteKeystroke(), isTyping: () => !gate.canFire() };
}

// True when an id was enqueued while typing held and later shown.
function heldThenShown(result) {
  return result.enqueues.some((enq) => {
    if (!result.trace[enq.seq] || result.trace[enq.seq].typing !== true) return false;
    return result.log.some((e) => e.type === "show" && e.id === enq.id && e.seq > enq.seq);
  });
}

// True when the generated calm values change Calm_Mode at least once mid-run.
function togglesMidRun(scenario) {
  let calm = scenario.initialCalm;
  for (const seg of scenario.segments) {
    if (seg.calm !== null && seg.calm !== calm) return true;
    if (seg.calm !== null) calm = seg.calm;
  }
  return false;
}

test("Property 9: Calm_Mode does not change quest behavior, and the engine is deterministic", () => {
  const stats = { runs: 0, severalShows: 0, typingHolds: 0, toggles: 0, reloadSaves: 0, mutantDiffers: 0 };

  fc.assert(
    fc.property(scenarioArb, (scenario) => {
      const on = run(scenario, "on");
      const off = run(scenario, "off");
      const mixed = run(scenario, "mixed");
      const none = run(scenario, "none");
      const mixedAgain = run(scenario, "mixed");

      // Calm on from the start vs off: same behavior and the same step-by-step trace.
      assert.deepStrictEqual(behavior(on), behavior(off), "Calm_Mode on vs off changed quest behavior");
      assert.deepStrictEqual(normTrace(on.trace), normTrace(off.trace), "Calm_Mode on vs off changed the trace");
      assert.deepStrictEqual(normTrace(mixed.trace), normTrace(off.trace), "mid-run Calm_Mode toggles changed the trace");

      // Mid-run toggles and "on" vs Calm_Mode never touched.
      assert.deepStrictEqual(behavior(mixed), behavior(none), "mid-run Calm_Mode toggles changed quest behavior");
      assert.deepStrictEqual(behavior(on), behavior(none), "Calm_Mode on vs never on changed quest behavior");

      // Determinism: the same timeline and settings give the same full result.
      assert.deepStrictEqual(mixedAgain, mixed, "the same timeline run twice gave different results");

      stats.runs += 1;
      if (on.log.filter((e) => e.type === "show").length >= 2) stats.severalShows += 1;
      if (heldThenShown(on)) stats.typingHolds += 1;
      if (togglesMidRun(scenario)) stats.toggles += 1;
      if (on.saves.some((s) => JSON.parse(s.json).shownQuestIds.length > 0)) stats.reloadSaves += 1;

      // Sensitivity: a gate that consulted Calm_Mode would be caught.
      const badOn = run(scenario, "on", { createGate: calmConsultingGate });
      const badOff = run(scenario, "off", { createGate: calmConsultingGate });
      if (JSON.stringify(badOn.log) !== JSON.stringify(badOff.log)) stats.mutantDiffers += 1;
    }),
    { numRuns: 200 },
  );

  // The property must be exercised on the cases that matter.
  assert.ok(stats.runs >= 200, `expected at least 200 runs, got ${stats.runs}`);
  assert.ok(stats.severalShows > 0, "no run showed several toasts");
  assert.ok(stats.typingHolds > 0, "no run held a toast for typing and showed it later");
  assert.ok(stats.toggles > 0, "no run toggled Calm_Mode mid-run");
  assert.ok(stats.reloadSaves > 0, "no run saved shown ids on a reload");
  assert.ok(stats.mutantDiffers > 0, "a Calm_Mode-consulting gate was never detected");
});
