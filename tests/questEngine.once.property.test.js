import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { QUEST_IDS } from "../src/game/quests.js";
import { normalizeShownIds } from "../src/game/progress.js";
import { runTimeline, shownOrder } from "./questSim.js";

// --- generators ---

// Realistic gaps: same instant, short UI gaps, seconds, and long idle stretches.
const dtArb = fc.oneof(
  { arbitrary: fc.constant(0), weight: 2 },
  { arbitrary: fc.integer({ min: 0, max: 400 }), weight: 3 },
  { arbitrary: fc.integer({ min: 0, max: 10_000 }), weight: 3 },
  { arbitrary: fc.integer({ min: 0, max: 70_000 }), weight: 2 },
);

// Every engine event, with the enqueuing ones weighted up so toasts do show.
// Unknown events and app ids are mixed in at a low weight (R3.7).
const eventArb = fc.oneof(
  { arbitrary: fc.constant({ type: "desktopShown" }), weight: 5 },
  {
    arbitrary: fc
      .constantFrom("explorer", "explorer", "notes", "recycle", "nope")
      .map((appId) => ({ type: "appOpened", appId })),
    weight: 4,
  },
  { arbitrary: fc.constant({ type: "diaryOpenedAfterSolve" }), weight: 3 },
  { arbitrary: fc.constant({ type: "dialogOpened" }), weight: 2 },
  { arbitrary: fc.constant({ type: "dialogClosed" }), weight: 2 },
  { arbitrary: fc.constant({ type: "wallpaperShown" }), weight: 1 },
  { arbitrary: fc.constant({ type: "wallpaperClosed" }), weight: 1 },
  { arbitrary: fc.boolean().map((hidden) => ({ type: "visibility", hidden })), weight: 2 },
  { arbitrary: fc.constant({ type: "activity" }), weight: 1 },
  { arbitrary: fc.constant({ type: "toastClosed" }), weight: 3 },
  { arbitrary: fc.constant({ type: "tick" }), weight: 1 },
  { arbitrary: fc.constant({ type: "bogus", id: "find-diary" }), weight: 1 },
);

// One timeline entry. A reload is often followed by desktopShown in the same
// entry, like a real page load, which is the case R3.5 is about.
const entryArb = fc.oneof(
  { arbitrary: fc.record({ dt: dtArb, event: eventArb }), weight: 10 },
  { arbitrary: fc.record({ dt: dtArb, reload: fc.constant(true) }), weight: 2 },
  {
    arbitrary: fc.record({
      dt: dtArb,
      reload: fc.constant(true),
      event: fc.constant({ type: "desktopShown" }),
    }),
    weight: 3,
  },
  { arbitrary: fc.record({ dt: dtArb, keystroke: fc.constant(true) }), weight: 3 },
  {
    arbitrary: fc.record({
      dt: dtArb,
      progress: fc.boolean().map((chapter1Complete) => ({ chapter1Complete })),
    }),
    weight: 2,
  },
  { arbitrary: fc.record({ dt: dtArb, calm: fc.boolean() }), weight: 1 },
  { arbitrary: fc.record({ dt: dtArb }), weight: 1 },
);

// A saved shownQuestIds from an earlier session: catalog ids, unknown strings
// and duplicates, so loading goes through the R9.4 normalization.
const savedIdsArb = fc.array(
  fc.oneof(
    { arbitrary: fc.constantFrom(...QUEST_IDS), weight: 1 },
    { arbitrary: fc.constantFrom("old-quest", "", "FIND-DIARY"), weight: 1 },
  ),
  { maxLength: 4 },
);

const scenarioArb = fc.record({
  timeline: fc.array(entryArb, { minLength: 1, maxLength: 40 }),
  chapter1Complete: fc.boolean(),
  savedIds: fc.oneof({ arbitrary: fc.constant([]), weight: 3 }, { arbitrary: savedIdsArb, weight: 1 }),
  calm: fc.boolean(),
  autoClose: fc.boolean(),
});

// --- helpers ---

// Ids that occur more than once in a list.
function duplicates(ids) {
  return ids.filter((id, i) => ids.indexOf(id) !== i);
}

// Runs one scenario. The saved ids go through a reload before anything else,
// so the first engine state comes from serialize then deserialize.
function run({ timeline, chapter1Complete, savedIds, calm, autoClose }) {
  const full = [{ reload: true }, ...timeline, { dt: 70_000 }, { dt: 70_000 }];
  return runTimeline(full, {
    progress: { chapter1Complete, shownQuestIds: savedIds },
    calm,
    autoClose,
  });
}

// Feature: hallowin-phase3-quest-notifications, Property 1: Each notification shows at most once, across reloads
// **Validates: Requirements 3.5, 4.4, 9.4, 12.2**
test("Property 1: each notification shows at most once, across reloads", () => {
  const seen = { runs: 0, withShow: 0, withTwoShows: 0, showAfterReloadAfterShow: 0 };

  fc.assert(
    fc.property(scenarioArb, (scenario) => {
      const result = run(scenario);
      const shown = shownOrder(result);
      const prior = normalizeShownIds(scenario.savedIds);

      // Counted together with the ids an earlier session already showed.
      const combined = [...prior, ...shown];
      assert.deepEqual(duplicates(combined), [], `shown twice: ${JSON.stringify({ prior, shown })}`);

      // Coverage: some runs show toasts, and some show after a reload that
      // followed an earlier show.
      seen.runs += 1;
      if (shown.length > 0) seen.withShow += 1;
      if (shown.length > 1) seen.withTwoShows += 1;
      const firstShow = result.log.find((e) => e.type === "show");
      const reloadAfter = firstShow && result.reloads.find((r) => r.seq > firstShow.seq);
      if (reloadAfter && result.log.some((e) => e.type === "show" && e.seq > reloadAfter.seq)) {
        seen.showAfterReloadAfterShow += 1;
      }
    }),
    { numRuns: 200 },
  );

  assert.ok(seen.withShow > seen.runs / 4, `too few runs show anything: ${JSON.stringify(seen)}`);
  assert.ok(seen.withTwoShows > 0, `no run shows two toasts: ${JSON.stringify(seen)}`);
  assert.ok(seen.showAfterReloadAfterShow > 0, `no run shows after a reload: ${JSON.stringify(seen)}`);
});
