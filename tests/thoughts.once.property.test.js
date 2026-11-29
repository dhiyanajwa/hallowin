import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { FILES, LATE_FILES } from "../src/game/files.js";
import { defaultProgress } from "../src/game/progress.js";
import { createShellSim } from "./thoughtSim.js";

// Feature: hallowin-inner-thoughts, Property 1: A Thought is never shown twice
// **Validates: Requirements 2.5, 2.12, 2.13, 2.14, 2.15, 3.5, 8.7, 12.8**
//
// How "no id starts twice across all shells since the last Reset" is read here:
// within one shell, no id may start twice, whatever the saves do. Across reloads,
// an id counts as shown only once a successful save has stored it. At each reload
// the carry-over set is the stored shownThoughtIds list. If a bubble's save fails
// and the page reloads before any later successful save, storage has lost that id,
// so the new shell may show it again. The test allows exactly that case and
// checks that every id a later successful save covered is carried over.
//
// "After an endingChosen event" is per shell: a new shell only knows the ending
// from the stored Progress (checked by "while the session Progress has
// endingChosen set").

const RUNS = { numRuns: 250 };
const CHOICE = "t-choice";

const ALL_IDS = Object.freeze([
  "t-desktop", "t-diary", "t-teamlink", "t-messages", "t-underneath", "t-contacts",
  "t-checkaddress", "t-private", "t-lookdeeper", "t-doorlog", "t-trace", "t-choice",
]);

const STORY_FILE_IDS = [...FILES, ...LATE_FILES].map((file) => file.id);

// The event that opens each chapter's reward (Chapter 1 opens the diary).
const CHAPTER_EVENT = Object.freeze({
  1: { type: "diaryOpenedAfterSolve" },
  2: { type: "fileOpenedAfterSolve", fileId: "messages.db" },
  3: { type: "fileOpenedAfterSolve", fileId: "contacts.zip" },
  4: { type: "fileOpenedAfterSolve", fileId: "Private/" },
  5: { type: "fileOpenedAfterSolve", fileId: "door_log.csv" },
  6: { type: "fileOpenedAfterSolve", fileId: "trace.exe" },
});

// Chapter flags 1 to n set to true.
function flagsUpTo(n) {
  const flags = {};
  for (let k = 1; k <= n; k += 1) flags[`chapter${k}Complete`] = true;
  return flags;
}

const isChoice = (value) => value === "A" || value === "B";

// --- generators ---

const dtArb = fc.oneof(
  { arbitrary: fc.constantFrom(0, 1, 250, 999, 1000, 1001, 3000, 7000, 7300), weight: 3 },
  { arbitrary: fc.integer({ min: 0, max: 3000 }), weight: 3 },
  { arbitrary: fc.integer({ min: 0, max: 20000 }), weight: 2 },
);

const fileIdArb = fc.oneof(
  { arbitrary: fc.constantFrom(...STORY_FILE_IDS, "thoughts.txt"), weight: 6 },
  { arbitrary: fc.string(), weight: 1 },
  { arbitrary: fc.anything().filter((v) => typeof v !== "string"), weight: 1 },
);

const triggerEvent = fc.oneof(
  { arbitrary: fc.constant({ type: "desktopShown" }), weight: 2 },
  { arbitrary: fc.constant({ type: "diaryOpenedAfterSolve" }), weight: 1 },
  { arbitrary: fileIdArb.map((fileId) => ({ type: "fileOpenedAfterSolve", fileId })), weight: 4 },
  { arbitrary: fc.constant({ type: "fileOpenedAfterSolve" }), weight: 1 },
);

const malformedEvent = fc.oneof(
  fc.anything(),
  fc.string().map((type) => ({ type })),
  fc.constantFrom("Tick", "desktopshown", "toString", "__proto__", "dismiss", "tick").map((type) => ({ type })),
);

// Forward-only Progress changes: flags only ever become true.
const progressPatch = fc.oneof(
  { arbitrary: fc.integer({ min: 1, max: 6 }).map((n) => ({ [`chapter${n}Complete`]: true })), weight: 2 },
  { arbitrary: fc.integer({ min: 0, max: 6 }).map(flagsUpTo), weight: 3 },
  { arbitrary: fc.constant({ tutorialComplete: true }), weight: 1 },
  { arbitrary: fc.constantFrom("A", "B").map((endingChosen) => ({ endingChosen })), weight: 1 },
);

// One action part of the shell runner (see tests/thoughtSim.js "timeline").
const actionPart = fc.oneof(
  fc.constantFrom("open", "close").map((dialog) => ({ dialog })),
  fc.constant({ keystroke: true }),
  fc.boolean().map((hidden) => ({ hidden })),
  fc.anything().map((visibilityReport) => ({ visibilityReport })),
  fc.constantFrom("enter", "leave").map((pointer) => ({ pointer })),
  fc.constantFrom("bubble", "outside", "none").map((focus) => ({ focus })),
  fc.constant({ click: true }),
  fc.constantFrom("Enter", "Escape", "a", "Tab").map((key) => ({ key })),
  fc.boolean().map((calm) => ({ calm })),
  fc.boolean().map((reducedMotion) => ({ reducedMotion })),
  fc.boolean().map((failSaves) => ({ failSaves })),
  fc.integer({ min: 1, max: 3 }).map((failNext) => ({ failNext })),
);

const withDt = (partArb) => fc.tuple(dtArb, partArb).map(([dt, part]) => [{ dt, ...part }]);

// One timeline group: a list of shell runner entries. Hostile events are markers
// built inside the property, so fast-check never prints a throwing object.
const group = fc.oneof(
  { arbitrary: dtArb.map((dt) => [{ dt }]), weight: 3 },
  { arbitrary: withDt(triggerEvent.map((event) => ({ event }))), weight: 5 },
  { arbitrary: withDt(actionPart), weight: 8 },
  { arbitrary: withDt(malformedEvent.map((event) => ({ event }))), weight: 1 },
  { arbitrary: withDt(fc.constantFrom("typeGetter", "fileIdGetter", "proxy").map((hostile) => ({ hostile }))), weight: 1 },
  { arbitrary: withDt(progressPatch.map((progress) => ({ progress }))), weight: 2 },
  { arbitrary: withDt(fc.constantFrom("A", "B").map((ending) => ({ ending }))), weight: 2 },
  { arbitrary: withDt(fc.constantFrom("A", "B").map((choice) => ({ event: { type: "endingChosen", choice } }))), weight: 1 },
  {
    // A dialog opens over whatever shows, then closes (R3.4, R3.5).
    arbitrary: fc.tuple(dtArb, dtArb).map(([dt1, dt2]) => [{ dt: dt1, dialog: "open" }, { dt: dt2, dialog: "close" }]),
    weight: 3,
  },
  {
    // A chapter solved: flags up to n, then that chapter's reward event.
    arbitrary: fc.tuple(fc.integer({ min: 1, max: 6 }), dtArb, dtArb)
      .map(([n, dt1, dt2]) => [{ dt: dt1, progress: flagsUpTo(n) }, { dt: dt2, event: CHAPTER_EVENT[n] }]),
    weight: 4,
  },
  {
    // A reload; a new Desktop usually reports desktopShown (R8.7).
    arbitrary: fc.tuple(dtArb, fc.boolean(), fc.boolean()).map(([dt, shown, reset]) => [
      reset ? { dt, reset: true } : { dt, reload: true },
      ...(shown ? [{ event: { type: "desktopShown" } }] : []),
    ]),
    weight: 2,
  },
);

// Ends every hold and lets the queue drain.
const DRAIN = Object.freeze([
  { dialog: "close", hidden: false, pointer: "leave", focus: "none" },
  { dt: 200000 },
]);

const timelineArb = fc.tuple(fc.array(group, { maxLength: 40, size: "medium" }), fc.boolean())
  .map(([groups, drain]) => [...groups.flat(), ...(drain ? DRAIN : [])]);

// Initial stored Progress: nothing, or a version 6 save at some level.
const storedArb = fc.oneof(
  { arbitrary: fc.constant(null), weight: 2 },
  {
    arbitrary: fc.record({
      level: fc.integer({ min: 0, max: 6 }),
      shownThoughtIds: fc.oneof(fc.constant([]), fc.shuffledSubarray(ALL_IDS)),
      endingChosen: fc.constantFrom(null, null, "A", "B"),
    }).map(({ level, shownThoughtIds, endingChosen }) => ({
      ...defaultProgress(),
      ...flagsUpTo(level),
      tutorialComplete: level > 0,
      shownThoughtIds,
      endingChosen,
    })),
    weight: 3,
  },
);

const optionsArb = fc.record({
  start: fc.constantFrom(0, 123456, 1_700_000_000_000),
  stored: storedArb,
  failSaves: fc.oneof({ arbitrary: fc.constant(false), weight: 4 }, { arbitrary: fc.constant(true), weight: 1 }),
  hidden: fc.oneof({ arbitrary: fc.constant(false), weight: 4 }, { arbitrary: fc.constant(true), weight: 1 }),
  calm: fc.boolean(),
  reducedMotion: fc.boolean(),
});

// Builds the hostile events from their markers.
function buildHostile(kind) {
  const error = new Error("boom");
  if (kind === "proxy") return new Proxy({}, { get() { throw error; }, has() { throw error; } });
  if (kind === "fileIdGetter") {
    return Object.defineProperty({ type: "fileOpenedAfterSolve" }, "fileId", {
      get() { throw error; }, enumerable: true,
    });
  }
  return Object.defineProperty({}, "type", { get() { throw error; }, enumerable: true });
}

function materialize(entry) {
  if (entry.hostile === undefined) return entry;
  return { dt: entry.dt, event: buildHostile(entry.hostile) };
}

// --- reading records safely ---

// True for an endingChosen event with "A" or "B" (hostile values read as false).
function isEndingEvent(event) {
  try {
    return event !== null && typeof event === "object" && event.type === "endingChosen" && isChoice(event.choice);
  } catch {
    return false;
  }
}

function entryReportsEnding(entry) {
  return isChoice(entry.ending) || (Object.prototype.hasOwnProperty.call(entry, "event") && isEndingEvent(entry.event));
}

function choiceIsActive(state) {
  if (!state) return false;
  const queued = state.queue.some((e) => e && e.id === CHOICE);
  return queued || (state.visible !== null && state.visible.id === CHOICE);
}

const describeStart = (s) => `${s.id} at t=${s.t} (seq ${s.seq}, shell ${s.shell})`;

// --- the run ---

// Runs the timeline entry by entry. Records, per shell, the carry-over list (the
// stored list at install) and the ending checks that need the state before an event.
function runTimeline(timeline, options) {
  const sim = createShellSim(options);
  const carry = [[...sim.session().shownThoughtIds]];
  for (const raw of timeline) {
    const entry = materialize(raw);
    if (entryReportsEnding(entry)) {
      // Let time run first, so the queue is read at the moment of the event.
      sim.apply({ dt: entry.dt });
      const wasActive = choiceIsActive(sim.state());
      sim.apply({ ...entry, dt: 0 });
      if (wasActive) {
        assert.ok(sim.sessionIds().includes(CHOICE), `${CHOICE} was queued at the ending but is not in the session list`);
      }
    } else {
      sim.apply(entry);
    }
    if (entry.reload || entry.reset) {
      const ids = [...sim.session().shownThoughtIds];
      assert.deepEqual(ids, sim.store.peek().shownThoughtIds, "the new shell did not load the stored list");
      carry[sim.current().index] = ids;
    }
    // R12.8: the session list always follows the engine's list, saved or not.
    assert.deepEqual(sim.sessionIds(), sim.state().shownIds, "session list differs from the engine's shownIds");
  }
  return { sim, result: sim.result(), carry };
}

// --- checks ---

// Within a shell, no id starts twice or while in the session list. Across shells of
// one epoch, a repeat is allowed only when the stored list lost the id (see top).
function checkOnce(result, carry) {
  const startedInShell = new Map();
  for (const s of result.starts) {
    assert.ok(ALL_IDS.includes(s.id), `unknown id started: ${s.id}`);
    assert.ok(!s.sessionIdsBefore.includes(s.id), `${describeStart(s)} started while in the session list`);
    const seen = startedInShell.get(s.shell) || new Set();
    assert.ok(!seen.has(s.id), `${describeStart(s)} started twice in one shell`);
    seen.add(s.id);
    startedInShell.set(s.shell, seen);
    assert.ok(!carry[s.shell].includes(s.id), `${describeStart(s)} was carried over from storage`);
  }
}

// R2.13: an id that started in a shell and was covered by a later successful bubble
// save of that shell is in the carry-over list of every later shell of the epoch.
function checkCarried(result, carry) {
  for (const s of result.starts) {
    const saved = result.bubbleSaves.some((v) => v.ok && v.shell === s.shell && v.seq > s.seq);
    if (!saved) continue;
    for (const shell of result.shells) {
      if (shell.index <= s.shell || shell.epoch !== s.epoch) continue;
      assert.ok(carry[shell.index].includes(s.id), `${describeStart(s)} was saved but not carried to shell ${shell.index}`);
    }
  }
}

// R2.14: t-choice never starts after an ending in the same shell, or while the
// session Progress has an ending.
function checkChoice(result) {
  for (const s of result.starts.filter((x) => x.id === CHOICE)) {
    const choice = s.progress ? s.progress.endingChosen : undefined;
    assert.ok(!isChoice(choice), `${describeStart(s)} started while endingChosen is ${choice}`);
    const ending = result.notified.find((n) => n.shell === s.shell && n.seq < s.seq && isEndingEvent(n.event));
    assert.ok(!ending, `${describeStart(s)} started after an endingChosen event at seq ${ending && ending.seq}`);
  }
}

// R2.12, R12.8: every bubble save is followed by the session update. A successful
// save stores exactly the session list; a failed one keeps the session list.
function checkSaves(result) {
  for (const save of result.bubbleSaves) {
    const change = result.shownChanges.find((c) => c.shell === save.shell && c.seq > save.seq);
    assert.ok(change, `no session update after the save at seq ${save.seq}`);
    if (save.ok) {
      assert.deepEqual(save.stored.shownThoughtIds, change.ids, `stored list differs from the session list (save seq ${save.seq})`);
    } else {
      assert.deepEqual(change.ids, save.stateIds, `a failed save changed the session list (save seq ${save.seq})`);
    }
  }
  // Each session update only adds ids at the end.
  for (const shell of result.shells) {
    let prev = null;
    for (const c of result.shownChanges.filter((x) => x.shell === shell.index)) {
      if (prev !== null) assert.deepEqual(c.ids.slice(0, prev.length), prev, `session list lost ids in shell ${shell.index}`);
      prev = c.ids;
    }
  }
}

function runAndCheck(timeline, options) {
  const { result, carry } = runTimeline(timeline, options);
  checkOnce(result, carry);
  checkCarried(result, carry);
  checkChoice(result);
  checkSaves(result);
  return result;
}

// --- tests ---

test("Property 1: A Thought is never shown twice", () => {
  fc.assert(
    fc.property(timelineArb, optionsArb, (timeline, options) => {
      runAndCheck(timeline, options);
    }),
    RUNS,
  );
});

test("Property 1: a full story run shows every Thought once, and a reload shows none again", () => {
  const timeline = [{ event: { type: "desktopShown" } }];
  for (let n = 1; n <= 6; n += 1) {
    timeline.push({ dt: 20000, progress: flagsUpTo(n) }, { event: CHAPTER_EVENT[n] });
  }
  timeline.push({ dt: 200000 }, { reload: true }, { event: { type: "desktopShown" } }, { dt: 200000 });
  const result = runAndCheck(timeline, {});
  assert.deepEqual(result.starts.map((s) => s.id), ALL_IDS);
  assert.deepEqual(result.stored.shownThoughtIds, ALL_IDS);
});

test("Property 1: t-choice queued at the ending is recorded, not shown", () => {
  const timeline = [{ event: { type: "desktopShown" } }];
  for (let n = 1; n <= 6; n += 1) {
    timeline.push({ dt: 20000, progress: flagsUpTo(n) }, { event: CHAPTER_EVENT[n] });
  }
  // t-trace is visible; a dialog closes it and queues t-choice, then the ending.
  timeline.push({ dt: 1500, dialog: "open" }, { dt: 100, ending: "A" }, { dialog: "close" }, { dt: 200000 });
  const result = runAndCheck(timeline, {});
  assert.ok(!result.starts.some((s) => s.id === CHOICE));
  assert.ok(result.sessionIds.includes(CHOICE));
  assert.ok(result.stored.shownThoughtIds.includes(CHOICE));
});

test("Property 1: a failed save keeps the id, and a later good save carries it over", () => {
  const timeline = [
    { failNext: 1, event: { type: "desktopShown" } },
    { dt: 1000 }, // t-desktop starts, its save fails
    { dt: 7000 }, // closes
    { dt: 20000, progress: flagsUpTo(1) },
    { event: CHAPTER_EVENT[1] },
    { dt: 1000 }, // t-diary starts, this save stores both ids
    { reload: true },
    { event: { type: "desktopShown" } },
    { dt: 200000 },
  ];
  const result = runAndCheck(timeline, {});
  const desktopStarts = result.starts.filter((s) => s.id === "t-desktop");
  assert.equal(desktopStarts.length, 1);
  assert.equal(result.bubbleSaves[0].ok, false);
});
