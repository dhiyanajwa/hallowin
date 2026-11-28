import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { runTimeline, coversSeq, lastAtOrBefore } from "./questSim.js";
import {
  isRelevant,
  WALLPAPER_GAP_MIN_MS,
  WALLPAPER_GAP_MAX_MS,
} from "../src/game/questEngine.js";
import { getQuest } from "../src/game/quests.js";
import { TYPING_WINDOW_MS } from "../src/game/scares.js";

// Feature: hallowin-phase3-quest-notifications, Property 4: Dialog, Wallpaper_Scare and hidden-page holds. (a) no Quest_Toast starts while a dialog is open, the Wallpaper_Scare_Toast is visible, or the page is hidden; (b) no Quest_Toast is visible at the same time as the Wallpaper_Scare_Toast; (c) every show after a Wallpaper_Scare_Toast close at c starts at or after c + 900; (d) when the queue is non-empty and no other hold applies, the next show starts no later than c + 1500.
// **Validates: Requirements 4.8, 5.2, 5.3, 5.4, 5.6, 5.7, 5.9, 12.2**

// --- generators ---

// Time steps: many short ones near the gaps, some toast-length, a few idle-length.
const dtArb = fc.oneof(
  { weight: 3, arbitrary: fc.constant(0) },
  { weight: 4, arbitrary: fc.integer({ min: 0, max: 600 }) },
  { weight: 4, arbitrary: fc.integer({ min: 0, max: 2500 }) },
  { weight: 2, arbitrary: fc.integer({ min: 0, max: 12_000 }) },
  { weight: 1, arbitrary: fc.integer({ min: 55_000, max: 70_000 }) },
);

// Events that can append to the Quest_Queue (notes is ignored by the engine).
const enqueueEvent = fc.constantFrom(
  { type: "desktopShown" },
  { type: "appOpened", appId: "explorer" },
  { type: "appOpened", appId: "notes" },
  { type: "diaryOpenedAfterSolve" },
);

// Hold events, also generated out of order (close without open, double open).
const holdEvent = fc.constantFrom(
  { type: "dialogOpened" },
  { type: "dialogClosed" },
  { type: "wallpaperShown" },
  { type: "wallpaperClosed" },
  { type: "visibility", hidden: true },
  { type: "visibility", hidden: false },
);

// One timeline entry. Each entry has exactly one of event, keystroke or progress.
const singleOp = fc.oneof(
  { weight: 4, arbitrary: fc.record({ dt: dtArb, event: holdEvent }) },
  { weight: 3, arbitrary: fc.record({ dt: dtArb, event: enqueueEvent }) },
  { weight: 1, arbitrary: fc.record({ dt: dtArb, keystroke: fc.constant(true) }) },
  {
    weight: 1,
    arbitrary: fc.record({ dt: dtArb, progress: fc.record({ chapter1Complete: fc.boolean() }) }),
  },
).map((entry) => [entry]);

// Wallpaper_Scare cycle with an optional enqueue while it is visible (as after a solve).
const scareMacro = fc
  .record({
    d1: dtArb,
    enqueue: fc.option(enqueueEvent, { nil: null }),
    dIn: fc.integer({ min: 0, max: 500 }),
    d2: fc.integer({ min: 0, max: 9_000 }),
  })
  .map(({ d1, enqueue, dIn, d2 }) => [
    { dt: d1, event: { type: "wallpaperShown" } },
    ...(enqueue ? [{ dt: dIn, event: enqueue }] : []),
    { dt: d2, event: { type: "wallpaperClosed" } },
  ]);

// Dialog or hidden-page hold with an enqueue inside it.
const holdMacro = fc
  .record({
    kind: fc.constantFrom("dialog", "hidden"),
    d1: dtArb,
    dIn: fc.integer({ min: 0, max: 2_000 }),
    d2: fc.integer({ min: 0, max: 5_000 }),
    enqueue: enqueueEvent,
  })
  .map(({ kind, d1, dIn, d2, enqueue }) => {
    const open = kind === "dialog" ? { type: "dialogOpened" } : { type: "visibility", hidden: true };
    const close = kind === "dialog" ? { type: "dialogClosed" } : { type: "visibility", hidden: false };
    return [
      { dt: d1, event: open },
      { dt: dIn, event: enqueue },
      { dt: d2, event: close },
    ];
  });

// Trailing entries let pending shows (and the c + 1500 window) play out.
const timelineArb = fc
  .array(
    fc.oneof(
      { weight: 5, arbitrary: singleOp },
      { weight: 2, arbitrary: scareMacro },
      { weight: 2, arbitrary: holdMacro },
    ),
    { minLength: 1, maxLength: 20 },
  )
  .map((parts) => [...parts.flat(), { dt: 2_000 }, { dt: 20_000 }]);

const startProgressArb = fc.record({ chapter1Complete: fc.boolean() });

// --- independent model of the hold states, from the timeline inputs and the log ---

// Per trace seq, after that entry: dialog, wallpaper, hidden from the input events,
// and the visible quest toast id from the show/close log.
function modelBySeq(result) {
  const logBySeq = new Map();
  for (const rec of result.log) {
    if (!logBySeq.has(rec.seq)) logBySeq.set(rec.seq, []);
    logBySeq.get(rec.seq).push(rec);
  }
  let dialog = false;
  let wallpaper = false;
  let hidden = false;
  let toast = null;
  return result.trace.map((entry, seq) => {
    const ev = entry.kind === "step" && entry.input ? entry.input.event : undefined;
    if (ev) {
      if (ev.type === "dialogOpened") dialog = true;
      if (ev.type === "dialogClosed") dialog = false;
      if (ev.type === "wallpaperShown") wallpaper = true;
      if (ev.type === "wallpaperClosed") wallpaper = false;
      if (ev.type === "visibility") hidden = ev.hidden;
    }
    for (const rec of logBySeq.get(seq) || []) toast = rec.type === "show" ? rec.id : null;
    return { dialog, wallpaper, hidden, toast };
  });
}

// Input event of trace entry `seq`, or undefined.
function inputEvent(result, seq) {
  const entry = result.trace[seq];
  return entry.kind === "step" && entry.input ? entry.input.event : undefined;
}

// (d) precondition for a Wallpaper_Scare_Toast close at seq cs, time ct. All of:
//   - the queue is non-empty right after the close step, and at least one queued id
//     is relevant against the progress at the close;
//   - no Quest_Toast is visible right after the close step;
//   - no dialog is open after the close step, and no dialogOpened in (cs, ct + 1500];
//   - the page is not hidden after the close step, and no hidden:true in (cs, ct + 1500];
//   - no wallpaperShown in (cs, ct + 1500];
//   - no typing in [ct, ct + 1500]: no keystroke with t in (ct - TYPING_WINDOW_MS, ct + 1500];
//   - no progress change and no reload in (cs, ct + 1500];
//   - the run lasts until at least ct + 1500.
function noOtherHold(result, model, close) {
  const { t: ct, seq: cs } = close;
  const limit = ct + WALLPAPER_GAP_MAX_MS;
  const after = result.trace[cs];
  const m = model[cs];
  if (result.end < limit) return false;
  if (after.state.queue.length === 0) return false;
  if (!after.state.queue.some((id) => isRelevant(getQuest(id), after.progress))) return false;
  if (m.toast !== null || m.dialog || m.hidden) return false;
  if (result.keystrokes.some((k) => k.t > ct - TYPING_WINDOW_MS && k.t <= limit)) return false;
  for (let seq = cs + 1; seq < result.trace.length && result.trace[seq].t <= limit; seq += 1) {
    const entry = result.trace[seq];
    if (entry.kind === "set" || entry.kind === "reload") return false;
    const ev = inputEvent(result, seq);
    if (!ev) continue;
    if (ev.type === "dialogOpened" || ev.type === "wallpaperShown") return false;
    if (ev.type === "visibility" && ev.hidden === true) return false;
  }
  return true;
}

// --- coverage counters (summed over all runs, checked after fc.assert) ---

const coverage = {
  heldDialog: 0, // steps with a non-empty queue while a dialog is open
  heldWallpaper: 0, // ... while the Wallpaper_Scare_Toast is visible
  heldHidden: 0, // ... while the page is hidden
  showsChecked: 0, // shows checked by (a)
  toastClosedByWallpaper: 0, // (b) a visible Quest_Toast closed by wallpaperShown
  gapShows: 0, // (c) shows within 1500 ms after a wallpaper close
  dCases: 0, // (d) closes that met the no-other-hold precondition
};

// --- the property ---

function checkRun(timeline, startProgress) {
  const result = runTimeline(timeline, { progress: startProgress });
  const model = modelBySeq(result);
  const { holds } = result;
  const shows = result.log.filter((e) => e.type === "show");

  result.trace.forEach((entry, seq) => {
    if (entry.state.queue.length === 0) return;
    if (model[seq].dialog) coverage.heldDialog += 1;
    if (model[seq].wallpaper) coverage.heldWallpaper += 1;
    if (model[seq].hidden) coverage.heldHidden += 1;
  });

  // (a) no show starts while a dialog is open, the wallpaper toast is visible, or the page is hidden.
  for (const show of shows) {
    coverage.showsChecked += 1;
    const m = model[show.seq];
    const where = `show ${show.id} at t=${show.t} seq=${show.seq}`;
    assert.ok(!m.dialog && !coversSeq(holds.dialog, show.seq), `(a) dialog open: ${where}`);
    assert.ok(!m.wallpaper && !coversSeq(holds.wallpaper, show.seq), `(a) wallpaper visible: ${where}`);
    assert.ok(!m.hidden && !coversSeq(holds.hidden, show.seq), `(a) page hidden: ${where}`);
  }

  // (b) the Quest_Toast and the Wallpaper_Scare_Toast are never visible together.
  model.forEach((m, seq) => {
    const where = `seq=${seq} t=${result.trace[seq].t}`;
    assert.ok(!(m.wallpaper && m.toast !== null), `(b) overlap (log/inputs) at ${where}`);
    assert.ok(
      !(coversSeq(holds.wallpaper, seq) && coversSeq(holds.visible, seq)),
      `(b) overlap (engine state) at ${where}`,
    );
  });
  coverage.toastClosedByWallpaper += result.log.filter(
    (e) => e.type === "close" && e.cause === "wallpaperShown",
  ).length;

  // (c) a show after a wallpaper close at c starts at or after c + 900.
  for (const show of shows) {
    const close = lastAtOrBefore(result.wallpaperCloses, show.seq);
    if (close === null) continue;
    if (show.t - close.t <= WALLPAPER_GAP_MAX_MS) coverage.gapShows += 1;
    assert.ok(
      show.t >= close.t + WALLPAPER_GAP_MIN_MS,
      `(c) show ${show.id} at t=${show.t} is ${show.t - close.t} ms after the close at t=${close.t}`,
    );
  }

  // (d) with no other hold, the next show starts no later than c + 1500.
  for (const close of result.wallpaperCloses) {
    if (!noOtherHold(result, model, close)) continue;
    coverage.dCases += 1;
    const next = shows.find((s) => s.seq > close.seq);
    assert.ok(
      next !== undefined && next.t <= close.t + WALLPAPER_GAP_MAX_MS,
      `(d) close at t=${close.t}: next show ${next ? `${next.id} at t=${next.t}` : "never"}`,
    );
  }
}

test("Property 4: dialog, Wallpaper_Scare_Toast and hidden-page holds", (t) => {
  fc.assert(
    fc.property(timelineArb, startProgressArb, (timeline, startProgress) => {
      checkRun(timeline, startProgress);
    }),
    { numRuns: 300 },
  );

  // Every sub-check must have been exercised at least once across the runs.
  t.diagnostic(`coverage ${JSON.stringify(coverage)}`);
  for (const [name, count] of Object.entries(coverage)) {
    assert.ok(count > 0, `coverage: ${name} was never exercised`);
  }
});
