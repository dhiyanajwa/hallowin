import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { runTimeline, coversSeq, lastAtOrBefore } from "./questSim.js";
import { IDLE_PERIOD_MS, isRelevant } from "../src/game/questEngine.js";
import { QUEST_CATALOG, getQuest } from "../src/game/quests.js";

// Feature: hallowin-phase3-quest-notifications, Property 8: Hidden time never counts toward the Idle_Period. For any timeline with page hidden and visible changes and Player_Activity, an Idle_Reminder is never queued before max(lastVisibleAt, lastActivityAt) + 60000.
// **Validates: Requirements 6.4, 6.5, 12.2**

const REMINDERS = QUEST_CATALOG.filter((def) => def.kind === "reminder");
const REMINDER_IDS = new Set(REMINDERS.map((def) => def.id));

// --- generators ---

// Time steps: short ones, toast-length ones, and idle-length ones around 60 s.
const dtArb = fc.oneof(
  { weight: 2, arbitrary: fc.constant(0) },
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 2_000 }) },
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 12_000 }) },
  { weight: 2, arbitrary: fc.integer({ min: 30_000, max: 70_000 }) },
  { weight: 2, arbitrary: fc.integer({ min: 55_000, max: 65_000 }) },
);

// Player_Activity, either as a keystroke (through the gate) or a pointer/wheel event.
const activityPart = fc.constantFrom({ keystroke: true }, { event: { type: "activity" } });

const visibilityEvent = fc.constantFrom(
  { type: "visibility", hidden: true },
  { type: "visibility", hidden: false },
);

// Other events, at a low weight, so pauses and toasts mix with the hidden changes.
const otherEvent = fc.constantFrom(
  { type: "appOpened", appId: "explorer" },
  { type: "dialogOpened" },
  { type: "dialogClosed" },
);

const singleOp = fc
  .oneof(
    { weight: 4, arbitrary: fc.record({ dt: dtArb, event: visibilityEvent }) },
    { weight: 3, arbitrary: activityPart.chain((part) => dtArb.map((dt) => ({ dt, ...part }))) },
    { weight: 2, arbitrary: fc.record({ dt: dtArb }) },
    { weight: 1, arbitrary: fc.record({ dt: dtArb, event: otherEvent }) },
    {
      weight: 1,
      arbitrary: fc.record({ dt: dtArb, progress: fc.record({ chapter1Complete: fc.boolean() }) }),
    },
  )
  .map((entry) => [entry]);

// Long hidden stretch, often after 50 to 60 s of idle visible time, then a wait.
// A "resume the remaining time" engine would queue the reminder soon after visible.
const longHiddenMacro = fc
  .record({
    lead: fc.option(
      fc.record({ dt: fc.integer({ min: 0, max: 3_000 }), part: activityPart }),
      { nil: null },
    ),
    idle: fc.oneof(
      { weight: 3, arbitrary: fc.integer({ min: 50_000, max: 59_999 }) },
      { weight: 1, arbitrary: fc.integer({ min: 0, max: 70_000 }) },
    ),
    hiddenFor: fc.integer({ min: 30_000, max: 200_000 }),
    after: fc.oneof(
      { weight: 2, arbitrary: fc.constant(IDLE_PERIOD_MS) },
      { weight: 2, arbitrary: fc.integer({ min: 0, max: 70_000 }) },
      { weight: 1, arbitrary: fc.integer({ min: 0, max: 5_000 }) },
    ),
  })
  .map(({ lead, idle, hiddenFor, after }) => [
    ...(lead ? [{ dt: lead.dt, ...lead.part }] : []),
    { dt: idle, event: { type: "visibility", hidden: true } },
    { dt: hiddenFor, event: { type: "visibility", hidden: false } },
    { dt: after },
  ]);

// Usually starts with desktopShown, so find-diary becomes the Active_Quest.
// The trailing entry lets a pending reminder fire.
const timelineArb = fc
  .record({
    desktop: fc.oneof({ weight: 9, arbitrary: fc.constant(true) }, { weight: 1, arbitrary: fc.constant(false) }),
    parts: fc.array(
      fc.oneof({ weight: 3, arbitrary: singleOp }, { weight: 2, arbitrary: longHiddenMacro }),
      { minLength: 1, maxLength: 15 },
    ),
  })
  .map(({ desktop, parts }) => [
    ...(desktop ? [{ dt: 0, event: { type: "desktopShown" } }] : []),
    ...parts.flat(),
    { dt: 70_000 },
  ]);

// --- independent model of the page visibility, from the timeline inputs ---

function inputEvent(entry) {
  return entry.kind === "step" && entry.input ? entry.input.event : undefined;
}

// Per trace seq: hidden after that entry. Also lists became-visible and became-hidden steps.
function visibilityModel(result) {
  let hidden = false;
  const hiddenBySeq = [];
  const shown = [];
  const hid = [];
  result.trace.forEach((entry, seq) => {
    const ev = inputEvent(entry);
    if (ev && ev.type === "visibility" && typeof ev.hidden === "boolean") {
      if (hidden && !ev.hidden) shown.push({ t: entry.t, seq });
      if (!hidden && ev.hidden) hid.push({ t: entry.t, seq });
      hidden = ev.hidden;
    }
    hiddenBySeq.push(hidden);
  });
  return { hiddenBySeq, becameVisible: shown, becameHidden: hid };
}

// --- helpers for the "fires exactly a full period later" check ---

// True when the state after seq has an Active_Quest whose reminder may still be queued,
// and no pause state holds.
function reminderDueAfter(result, seq) {
  const { state, progress } = result.trace[seq];
  if (state.queue.length > 0 || state.visibleId !== null || state.dialogOpen || state.hidden) {
    return false;
  }
  let activeId = null;
  for (let i = state.shownIds.length - 1; i >= 0 && activeId === null; i -= 1) {
    const def = getQuest(state.shownIds[i]);
    if (def && def.kind === "quest") activeId = def.id;
  }
  if (activeId === null || !isRelevant(getQuest(activeId), progress)) return false;
  const reminder = REMINDERS.find((def) => def.questId === activeId);
  if (!reminder || state.shownIds.includes(reminder.id)) return false;
  return !result.enqueues.some((e) => e.id === reminder.id && e.seq <= seq);
}

// True when nothing but wake ticks happens after seq up to time `until`, and the run reaches it.
function quietUntil(result, seq, until) {
  for (let i = seq + 1; i < result.trace.length; i += 1) {
    const entry = result.trace[i];
    if (entry.t > until) return true;
    const isWake = entry.kind === "step" && entry.input && entry.input.wake === true;
    if (!isWake) return false;
  }
  return result.end >= until;
}

// --- coverage counters (summed over all runs, checked after fc.assert) ---

const coverage = {
  remindersChecked: 0, // reminder enqueues checked against the bound
  boundByVisible: 0, // ... where the last became-visible was the later of the two
  longHiddenAfterIdle: 0, // visible again after >= 30 s hidden that followed >= 50 s idle visible
  exactAfterLongIdle: 0, // ... and the reminder then queued exactly a full period later
  exactAfterVisible: 0, // any quiet became-visible followed by the reminder a full period later
};

// --- the property ---

function checkRun(timeline) {
  const result = runTimeline(timeline);
  const model = visibilityModel(result);

  // The harness's became-visible list matches the input model.
  assert.deepEqual(
    result.becameVisible.map((v) => v.seq),
    model.becameVisible.map((v) => v.seq),
    "becameVisible differs from the visibility inputs",
  );

  // Safety: no reminder is queued while hidden, or before max(lastVisible, lastActivity) + period.
  for (const enq of result.enqueues) {
    if (!REMINDER_IDS.has(enq.id)) continue;
    coverage.remindersChecked += 1;
    const where = `${enq.id} queued at t=${enq.t} seq=${enq.seq}`;
    assert.ok(!model.hiddenBySeq[enq.seq], `queued while hidden (inputs): ${where}`);
    assert.ok(!coversSeq(result.holds.hidden, enq.seq), `queued while hidden (engine): ${where}`);
    const visible = lastAtOrBefore(model.becameVisible, enq.seq);
    const active = lastAtOrBefore(result.activity, enq.seq);
    const visibleAt = visible ? visible.t : -Infinity;
    const activeAt = active ? active.t : -Infinity;
    const bound = Math.max(visibleAt, activeAt) + IDLE_PERIOD_MS;
    if (visible && visibleAt >= activeAt) coverage.boundByVisible += 1;
    assert.ok(
      enq.t >= bound,
      `${where}, before ${bound} (last visible t=${visibleAt}, last activity t=${activeAt})`,
    );
  }

  // Full restart: after a quiet became-visible, the reminder is queued exactly a period later.
  for (const v of model.becameVisible) {
    const hide = lastAtOrBefore(model.becameHidden, v.seq);
    const before = hide && hide.seq > 0 ? result.trace[hide.seq - 1].state.idleSince : null;
    const idleBefore = typeof before === "number" ? hide.t - before : 0;
    const long = hide !== null && v.t - hide.t >= 30_000 && idleBefore >= 50_000;
    if (long) coverage.longHiddenAfterIdle += 1;

    const due = v.t + IDLE_PERIOD_MS;
    if (!reminderDueAfter(result, v.seq) || !quietUntil(result, v.seq, due)) continue;
    const fired = result.enqueues.find((e) => REMINDER_IDS.has(e.id) && e.seq > v.seq);
    assert.ok(
      fired !== undefined && fired.t === due,
      `visible at t=${v.t}: reminder expected at t=${due}, got ${fired ? `t=${fired.t}` : "never"}`,
    );
    coverage.exactAfterVisible += 1;
    if (long) coverage.exactAfterLongIdle += 1;
  }
}

test("Property 8: hidden time never counts toward the Idle_Period", (t) => {
  fc.assert(
    fc.property(timelineArb, (timeline) => {
      checkRun(timeline);
    }),
    { numRuns: 300 },
  );

  // Every check must have been exercised across the runs.
  t.diagnostic(`coverage ${JSON.stringify(coverage)}`);
  for (const [name, count] of Object.entries(coverage)) {
    assert.ok(count > 0, `coverage: ${name} was never exercised`);
  }
});
