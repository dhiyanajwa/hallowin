import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { runTimeline, isIdlePaused } from "./questSim.js";
import { IDLE_PERIOD_MS } from "../src/game/questEngine.js";
import { QUEST_CATALOG, getQuest } from "../src/game/quests.js";

// Feature: hallowin-phase3-quest-notifications, Property 7: For any timeline of Player_Activity, dialog, toast and time events, the Idle_Reminder is queued only when an Active_Quest with that reminder exists. It is queued only at a time t where the window [t - 60000, t] contains no Player_Activity and no pause state. It is queued at most once per Active_Quest over the whole run.
// **Validates: Requirements 6.1, 6.2, 6.3, 6.6, 6.7, 12.2**

// Idle_Period from the glossary (60 seconds with no Player_Activity).
const IDLE_MS = 60_000;

const REMINDERS = QUEST_CATALOG.filter((def) => def.kind === "reminder");
const REMINDER_IDS = new Set(REMINDERS.map((def) => def.id));

// --- generators ---

// Short and toast-length steps, plus long quiet periods so reminders can fire.
const dtArb = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 2_000 }) },
  { weight: 2, arbitrary: fc.integer({ min: 0, max: 12_000 }) },
  { weight: 2, arbitrary: fc.integer({ min: 60_000, max: 90_000 }) },
);

// Activity right before or right at the end of an Idle_Period.
const nearIdleDt = fc.oneof(
  { weight: 4, arbitrary: fc.integer({ min: 55_000, max: IDLE_MS - 1 }) },
  { weight: 1, arbitrary: fc.integer({ min: IDLE_MS - 5, max: IDLE_MS + 5 }) },
);

// Player_Activity: a pointer/wheel event, or a keystroke (also fed to the gate).
const activityPart = fc.oneof(
  fc.constant({ event: { type: "activity" } }),
  fc.constant({ keystroke: true }),
);

// Events that change a pause state, enqueue quests, or close a toast.
const engineEvent = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom({ type: "dialogOpened" }, { type: "dialogClosed" }) },
  {
    weight: 2,
    arbitrary: fc.constantFrom({ type: "visibility", hidden: true }, { type: "visibility", hidden: false }),
  },
  {
    weight: 3,
    arbitrary: fc.constantFrom(
      { type: "desktopShown" },
      { type: "appOpened", appId: "explorer" },
      { type: "appOpened", appId: "notes" },
      { type: "diaryOpenedAfterSolve" },
    ),
  },
  { weight: 2, arbitrary: fc.constant({ type: "toastClosed" }) },
  { weight: 1, arbitrary: fc.constantFrom({ type: "wallpaperShown" }, { type: "wallpaperClosed" }) },
);

// One timeline entry (wrapped in an array so macros can add several).
const singleOp = fc
  .oneof(
    { weight: 5, arbitrary: fc.record({ dt: dtArb, event: engineEvent }) },
    { weight: 3, arbitrary: fc.tuple(dtArb, activityPart).map(([dt, part]) => ({ dt, ...part })) },
    { weight: 2, arbitrary: fc.record({ dt: fc.integer({ min: 60_000, max: 90_000 }) }) },
    // Chapter 1 only ever goes from incomplete to complete in the game.
    { weight: 1, arbitrary: fc.record({ dt: dtArb, progress: fc.constant({ chapter1Complete: true }) }) },
    { weight: 1, arbitrary: fc.record({ dt: dtArb, reload: fc.constant(true) }) },
  )
  .map((entry) => [entry]);

// Activity just before the Idle_Period ends, sometimes repeated.
const postponeMacro = fc
  .array(fc.tuple(nearIdleDt, activityPart), { minLength: 1, maxLength: 3 })
  .map((list) => list.map(([dt, part]) => ({ dt, ...part })));

// Trailing quiet time lets a pending reminder (and its toast) play out.
const timelineArb = fc
  .array(
    fc.oneof({ weight: 5, arbitrary: singleOp }, { weight: 2, arbitrary: postponeMacro }),
    { minLength: 1, maxLength: 14 },
  )
  .map((parts) => [...parts.flat(), { dt: 70_000 }, { dt: 20_000 }]);

// Saves the game can produce, including ones with no Active_Quest or one without a reminder.
const startProgressArb = fc.constantFrom(
  { chapter1Complete: false, shownQuestIds: [] },
  { chapter1Complete: false, shownQuestIds: ["find-diary"] },
  { chapter1Complete: false, shownQuestIds: ["find-diary", "learn-print"] },
  { chapter1Complete: false, shownQuestIds: ["find-diary", "find-diary-reminder"] },
  { chapter1Complete: true, shownQuestIds: ["find-diary"] },
  { chapter1Complete: true, shownQuestIds: ["find-diary", "learn-print", "diary-unlocked", "messages-db"] },
);

// --- independent model (from the requirements, not from the engine's idleSince) ---

// Relevance_Conditions written from the requirement text.
function relevantModel(def, progress) {
  const done = !!(progress && progress.chapter1Complete === true);
  if (def.relevance === undefined) return true;
  if (def.relevance === "chapter1Incomplete") return !done;
  if (def.relevance === "chapter1Complete") return done;
  return false;
}

// Shown_Ids before trace seq `s`: the save at the start plus every show with seq < s.
function shownBefore(result, initialShown, s) {
  const shown = [...initialShown];
  for (const rec of result.log) {
    if (rec.type === "show" && rec.seq < s) shown.push(rec.id);
  }
  return shown;
}

// Active_Quest: the last shown `quest` while its relevance holds, else null.
function activeQuestModel(shown, progress) {
  for (let i = shown.length - 1; i >= 0; i -= 1) {
    const def = getQuest(shown[i]);
    if (def && def.kind === "quest") return relevantModel(def, progress) ? def.id : null;
  }
  return null;
}

// Per-seq lookups for the queue observations of the harness.
function indexBySeq(records) {
  const map = new Map();
  records.forEach((rec, index) => {
    if (!map.has(rec.seq)) map.set(rec.seq, []);
    map.get(rec.seq).push({ ...rec, index });
  });
  return map;
}

// Start of the Idle_Period count that is running at trace seq `s` (R6.2, R6.3):
// the latest of the page start (install or reload), the last Player_Activity at or
// before `s` (unless excluded), and the last moment a pause state was present.
// A pause is present at entry j when the state before j or after j is paused, or
// when j queued or dropped ids (the queue was non-empty inside the step).
// At `s` itself, only the state before `s` and earlier enqueues of the same step count.
function countStartAt(result, s, { includeActivityAtS = true, enqueueIndex = Infinity, bySeq }) {
  let start = -Infinity;
  for (let j = 0; j <= s; j += 1) {
    const entry = result.trace[j];
    if (entry.kind === "install" || entry.kind === "reload") start = Math.max(start, entry.t);
    const pausedBefore = j > 0 && isIdlePaused(result.trace[j - 1].state);
    if (pausedBefore) start = Math.max(start, entry.t);
    if (j < s) {
      const touched =
        isIdlePaused(entry.state) || bySeq.enqueues.has(j) || bySeq.drops.has(j);
      if (touched) start = Math.max(start, entry.t);
    } else {
      const earlier = (bySeq.enqueues.get(j) || []).some((rec) => rec.index < enqueueIndex);
      if (earlier) start = Math.max(start, entry.t);
    }
  }
  for (const act of result.activity) {
    if (act.seq < s || (act.seq === s && includeActivityAtS)) start = Math.max(start, act.t);
  }
  return start;
}

// The Active_Quest's Idle_Reminder def, or null when there is none.
function reminderFor(activeId) {
  return activeId === null ? null : REMINDERS.find((def) => def.questId === activeId) || null;
}

// --- coverage counters (summed over all runs, checked after fc.assert) ---

const coverage = {
  runsWithReminder: 0, // runs where an Idle_Reminder was enqueued
  runsPostponed: 0, // runs where activity just before 60 s restarted a running count
  quietWithoutReminder: 0, // full quiet periods with no Active_Quest or no reminder (c)
  reminderShown: 0, // reminders that became visible
  reloadsChecked: 0, // runs with a reload and a shown reminder (b across saves)
};

// --- the property ---

function checkRun(timeline, startProgress) {
  const result = runTimeline(timeline, { progress: startProgress });
  const initialShown = startProgress.shownQuestIds;
  const bySeq = { enqueues: indexBySeq(result.enqueues), drops: indexBySeq(result.drops) };
  const reminderEnqueues = result.enqueues
    .map((rec, index) => ({ ...rec, index }))
    .filter((rec) => REMINDER_IDS.has(rec.id));

  for (const rec of reminderEnqueues) {
    const entry = result.trace[rec.seq];
    const where = `${rec.id} enqueued at t=${rec.t} seq=${rec.seq}`;

    // (a) a full un-paused Idle_Period with no Player_Activity came first.
    const start = countStartAt(result, rec.seq, { enqueueIndex: rec.index, bySeq });
    assert.ok(
      rec.t - start >= IDLE_MS,
      `(a) ${where}: only ${rec.t - start} ms since the count restarted at t=${start}`,
    );

    // (c) it belongs to the Active_Quest at that moment.
    const active = activeQuestModel(shownBefore(result, initialShown, rec.seq), entry.progress);
    assert.ok(active !== null, `(c) ${where}: no Active_Quest`);
    assert.equal(getQuest(rec.id).questId, active, `(c) ${where}: Active_Quest is ${active}`);
  }

  // (b) each Idle_Reminder is shown at most once per save, and is enqueued at most
  // once per page session and never after it was shown.
  const sessionStarts = [0, ...result.reloads.map((r) => r.seq)];
  for (const id of REMINDER_IDS) {
    const shows = result.log.filter((e) => e.type === "show" && e.id === id);
    const savedShown = initialShown.includes(id) ? 1 : 0;
    assert.ok(savedShown + shows.length <= 1, `(b) ${id} shown ${savedShown + shows.length} times`);
    coverage.reminderShown += shows.length;
    if (shows.length > 0 && result.reloads.length > 0) coverage.reloadsChecked += 1;

    const enqueues = reminderEnqueues.filter((rec) => rec.id === id);
    for (const rec of enqueues) {
      assert.ok(!savedShown, `(b) ${id} enqueued at t=${rec.t} although the save has it shown`);
      assert.ok(
        !shows.some((s) => s.seq < rec.seq),
        `(b) ${id} enqueued at t=${rec.t} after it was shown`,
      );
    }
    sessionStarts.forEach((from, i) => {
      const to = i + 1 < sessionStarts.length ? sessionStarts[i + 1] : Infinity;
      const count = enqueues.filter((rec) => rec.seq >= from && rec.seq < to).length;
      assert.ok(count <= 1, `(b) ${id} enqueued ${count} times in one page session`);
    });
  }

  if (reminderEnqueues.length > 0) coverage.runsWithReminder += 1;

  // Coverage: activity that restarted a count 55 to 60 s in, with a reminder still due.
  const postponed = result.activity.some((act) => {
    if (act.seq > 0 && isIdlePaused(result.trace[act.seq - 1].state)) return false;
    const start = countStartAt(result, act.seq, { includeActivityAtS: false, enqueueIndex: -1, bySeq });
    const elapsed = act.t - start;
    if (elapsed < 55_000 || elapsed >= IDLE_MS) return false;
    const shown = shownBefore(result, initialShown, act.seq);
    const def = reminderFor(activeQuestModel(shown, result.trace[act.seq].progress));
    return def !== null && !shown.includes(def.id);
  });
  if (postponed) coverage.runsPostponed += 1;

  // Coverage for (c): a full quiet period passed while no reminder could apply.
  result.trace.forEach((entry, seq) => {
    if (isIdlePaused(entry.state)) return;
    const start = countStartAt(result, seq, { enqueueIndex: Infinity, bySeq });
    if (entry.t - start < IDLE_MS) return;
    const active = activeQuestModel(shownBefore(result, initialShown, seq + 1), entry.progress);
    if (reminderFor(active) === null) coverage.quietWithoutReminder += 1;
  });
}

test("Property 7: Idle_Reminder timing and uniqueness", (t) => {
  assert.equal(IDLE_PERIOD_MS, IDLE_MS, "engine Idle_Period must be 60 seconds");

  fc.assert(
    fc.property(timelineArb, startProgressArb, (timeline, startProgress) => {
      checkRun(timeline, startProgress);
    }),
    { numRuns: 300 },
  );

  // Every sub-check must have been exercised across the runs.
  t.diagnostic(`coverage ${JSON.stringify(coverage)}`);
  for (const [name, count] of Object.entries(coverage)) {
    assert.ok(count > 0, `coverage: ${name} was never exercised`);
  }
});
