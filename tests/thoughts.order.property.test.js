import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { FILES, LATE_FILES } from "../src/game/files.js";
import { runEngineTimeline, startOrder, bubbleLog, maxVisible } from "./thoughtSim.js";

// Feature: hallowin-inner-thoughts, Property 2: Thoughts start in queue order and never early
// **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.6, 2.7, 2.11, 3.7, 3.12, 8.8**

const RUNS = { numRuns: 250 };
const DELAY_MS = 1000; // Thought_Delay
const GAP_MS = 1000; // Thought_Gap

// Literal copy of the R1.1 Leaders, so the checks do not read the catalog.
const LEADER_OF = Object.freeze({
  "t-teamlink": "t-diary",
  "t-underneath": "t-messages",
  "t-checkaddress": "t-contacts",
  "t-lookdeeper": "t-private",
  "t-choice": "t-trace",
});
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

// --- generators ---

const dtArb = fc.oneof(
  { arbitrary: fc.constantFrom(0, 1, 249, 250, 251, 999, 1000, 1001, 7000, 8000), weight: 3 },
  { arbitrary: fc.integer({ min: 0, max: 3000 }), weight: 3 },
  { arbitrary: fc.integer({ min: 0, max: 20000 }), weight: 2 },
);

const fileIdArb = fc.oneof(
  { arbitrary: fc.constantFrom(...STORY_FILE_IDS, "thoughts.txt"), weight: 6 },
  { arbitrary: fc.string(), weight: 1 },
  { arbitrary: fc.anything().filter((v) => typeof v !== "string"), weight: 1 },
);

const triggerEvent = fc.oneof(
  fc.constant({ type: "desktopShown" }),
  fc.constant({ type: "diaryOpenedAfterSolve" }),
  fileIdArb.map((fileId) => ({ type: "fileOpenedAfterSolve", fileId })),
  fc.constant({ type: "fileOpenedAfterSolve" }),
);

const flagValue = fc.oneof({ arbitrary: fc.boolean(), weight: 4 }, { arbitrary: fc.anything(), weight: 1 });

const controlEvent = fc.oneof(
  fc.oneof(fc.constantFrom("A", "B"), fc.anything()).map((choice) => ({ type: "endingChosen", choice })),
  fc.constant({ type: "dialogOpened" }),
  fc.constant({ type: "dialogClosed" }),
  flagValue.map((hidden) => ({ type: "visibility", hidden })),
  flagValue.map((inside) => ({ type: "pointer", inside })),
  flagValue.map((inside) => ({ type: "focus", inside })),
  fc.constant({ type: "dismiss" }),
  fc.constant({ type: "tick" }),
);

const malformedEvent = fc.oneof(
  fc.anything(),
  fc.string().map((type) => ({ type })),
  fc.constantFrom("Tick", "desktopshown", "toString", "__proto__").map((type) => ({ type })),
);

const progressPatch = fc.oneof(
  fc.integer({ min: 1, max: 6 }).map((n) => ({ [`chapter${n}Complete`]: true })),
  fc.integer({ min: 0, max: 6 }).map(flagsUpTo),
  fc.constant({ tutorialComplete: true }),
  fc.constantFrom("A", "B").map((endingChosen) => ({ endingChosen })),
);

// One timeline group: a list of runner entries. Hostile events are plain markers here
// and built inside the property, so fast-check never prints a throwing object.
const group = fc.oneof(
  { arbitrary: dtArb.map((dt) => [{ dt }]), weight: 3 },
  { arbitrary: fc.tuple(dtArb, triggerEvent).map(([dt, event]) => [{ dt, event }]), weight: 5 },
  { arbitrary: fc.tuple(dtArb, controlEvent).map(([dt, event]) => [{ dt, event }]), weight: 5 },
  { arbitrary: fc.tuple(dtArb, malformedEvent).map(([dt, event]) => [{ dt, event }]), weight: 1 },
  {
    arbitrary: fc.tuple(dtArb, fc.constantFrom("typeGetter", "fileIdGetter", "proxy"))
      .map(([dt, hostile]) => [{ dt, hostile }]),
    weight: 1,
  },
  { arbitrary: fc.tuple(dtArb, fc.boolean()).map(([dt, typing]) => [{ dt, typing }]), weight: 3 },
  { arbitrary: fc.tuple(dtArb, progressPatch).map(([dt, progress]) => [{ dt, progress }]), weight: 2 },
  {
    // A dialog opens (closing any visible Thought) and closes again (R3.7).
    arbitrary: fc.tuple(dtArb, dtArb).map(([dt1, dt2]) => [
      { dt: dt1, event: { type: "dialogOpened" } }, { dt: dt2, event: { type: "dialogClosed" } },
    ]),
    weight: 3,
  },
  {
    // A chapter solved: flags up to n, then that chapter's reward event.
    arbitrary: fc.tuple(fc.integer({ min: 1, max: 6 }), dtArb, dtArb)
      .map(([n, dt1, dt2]) => [{ dt: dt1, progress: flagsUpTo(n) }, { dt: dt2, event: CHAPTER_EVENT[n] }]),
    weight: 4,
  },
);

// Ends every hold and lets the queue drain.
const DRAIN = Object.freeze([
  { typing: false, event: { type: "dialogClosed" } },
  { event: { type: "visibility", hidden: false } },
  { event: { type: "pointer", inside: false } },
  { event: { type: "focus", inside: false } },
  { dt: 200000 },
]);

const mostlyTrue = fc.oneof({ arbitrary: fc.constant(true), weight: 3 }, { arbitrary: fc.constant(false), weight: 1 });
const mostlyFalse = mostlyTrue.map((v) => !v);

const timelineArb = fc.tuple(fc.array(group, { maxLength: 40, size: "medium" }), mostlyTrue)
  .map(([groups, drain]) => [...groups.flat(), ...(drain ? DRAIN : [])]);

const initialProgress = fc.record({
  level: fc.integer({ min: 0, max: 6 }),
  tutorialComplete: fc.boolean(),
  endingChosen: fc.constantFrom(null, null, "A", "B"),
}).map(({ level, tutorialComplete, endingChosen }) => ({ ...flagsUpTo(level), tutorialComplete, endingChosen }));

const optionsArb = fc.record({
  start: fc.oneof(fc.constant(0), fc.integer({ min: 0, max: 1_000_000 }), fc.constant(1_700_000_000_000)),
  shownIds: fc.oneof(
    { arbitrary: fc.constant([]), weight: 3 },
    { arbitrary: fc.shuffledSubarray(ALL_IDS), weight: 2 },
    { arbitrary: fc.array(fc.oneof(fc.constantFrom(...ALL_IDS), fc.string()), { maxLength: 6 }), weight: 1 },
  ),
  progress: initialProgress,
  typing: mostlyFalse,
  hidden: mostlyFalse,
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

function materialize(timeline) {
  return timeline.map((entry) => {
    if (entry.hostile === undefined) return entry;
    return { dt: entry.dt, event: buildHostile(entry.hostile) };
  });
}

// --- checks ---

const describeStart = (s) => `${s.id} at t=${s.t} (seq ${s.seq})`;

// The accepted offer of an id (ids are accepted once per run).
function offerOf(result, id) {
  return result.offers.find((o) => o.id === id) || null;
}

function recordedOf(result, id) {
  return result.recorded.find((r) => r.id === id) || null;
}

// R2.1 to R2.3, R2.6, R3.7, R8.8: every start has an accepted offer and is never early.
function checkNeverEarly(result) {
  for (const s of result.starts) {
    const offer = offerOf(result, s.id);
    assert.ok(offer !== null, `${describeStart(s)} started without an accepted offer`);
    assert.ok(s.t >= s.dueAt, `${describeStart(s)} started before its Due_Time ${s.dueAt}`);
    if (offer.source === "follower") {
      const leader = LEADER_OF[s.id];
      const close = result.closes.find((c) => c.id === leader && c.seq === offer.seq);
      assert.ok(close, `${describeStart(s)} was queued without its Leader ${leader} closing`);
      assert.ok(s.seq > close.seq, `${describeStart(s)} started before its Leader closed`);
      assert.ok(s.t >= close.t + GAP_MS, `${describeStart(s)} started less than 1000 ms after its Leader closed`);
    } else {
      assert.ok(s.t >= offer.t + DELAY_MS, `${describeStart(s)} started less than 1000 ms after its event`);
    }
  }
}

// R2.7: every start is at least Thought_Gap after the previous close.
function checkGap(result) {
  let lastClose = null;
  for (const entry of bubbleLog(result)) {
    if (entry.type === "close") {
      lastClose = entry;
    } else if (lastClose !== null) {
      assert.ok(
        entry.t >= lastClose.t + GAP_MS,
        `${describeStart(entry)} started ${entry.t - lastClose.t} ms after ${lastClose.id} closed`,
      );
    }
  }
}

// R2.6, R3.7: the first start after a Leader's close is its Follower, unless the
// Follower was recorded by the ending rule before that start.
function checkFollowersFirst(result) {
  for (const offer of result.offers.filter((o) => o.source === "follower")) {
    const next = result.starts.find((s) => s.seq >= offer.seq);
    if (!next || next.id === offer.id) continue;
    const rec = recordedOf(result, offer.id);
    assert.ok(
      rec !== null && rec.seq <= next.seq,
      `${describeStart(next)} started before Follower ${offer.id} (queued at seq ${offer.seq})`,
    );
  }
}

// R2.11: Thoughts that are not queued as Followers start in acceptance order. Every
// earlier accepted one has started or been recorded by then.
function checkAcceptanceOrder(result) {
  const backOffers = result.offers.filter((o) => o.source !== "follower");
  for (const s of result.starts) {
    const index = backOffers.findIndex((o) => o.id === s.id);
    if (index < 0) continue;
    for (const earlier of backOffers.slice(0, index)) {
      const started = result.starts.find((x) => x.id === earlier.id);
      const rec = recordedOf(result, earlier.id);
      assert.ok(
        (started && started.seq < s.seq) || (rec !== null && rec.seq <= s.seq),
        `${describeStart(s)} started before ${earlier.id}, accepted earlier at seq ${earlier.seq}`,
      );
    }
  }
}

// R2.11: an independent Thought_Queue built from the accepted offers (Followers at
// the front, others at the back, recorded ids removed). Every start is its head.
function checkQueueModel(result) {
  const queue = [];
  const atSeq = (list, seq) => list.filter((x) => x.seq === seq);
  for (let seq = 0; seq < result.trace.length; seq += 1) {
    for (const o of atSeq(result.offers, seq)) {
      if (o.front) queue.unshift(o.id);
      else queue.push(o.id);
    }
    for (const r of atSeq(result.recorded, seq)) {
      const i = queue.indexOf(r.id);
      if (i >= 0) queue.splice(i, 1);
    }
    for (const s of atSeq(result.starts, seq)) {
      assert.equal(s.id, queue[0], `${describeStart(s)} is not the queue head [${queue.join(", ")}]`);
      queue.shift();
    }
  }
}

function runAndCheck(timeline, options) {
  let result;
  assert.doesNotThrow(() => {
    result = runEngineTimeline(materialize(timeline), options);
  });
  for (const step of result.trace.filter((e) => e.kind === "step")) {
    assert.ok(step.showId === null || typeof step.showId === "string");
    assert.ok(Array.isArray(step.recordedIds));
  }
  assert.ok(maxVisible(result) <= 1, "more than one Thought visible at once");
  checkNeverEarly(result);
  checkGap(result);
  checkFollowersFirst(result);
  checkAcceptanceOrder(result);
  checkQueueModel(result);
  return result;
}

// --- tests ---

test("Property 2: Thoughts start in queue order and never early", () => {
  fc.assert(
    fc.property(timelineArb, optionsArb, (timeline, options) => {
      runAndCheck(timeline, options);
    }),
    RUNS,
  );
});

test("Property 2: a full story run starts every Thought in order", () => {
  // Sanity check that the generators' happy path reaches Followers and chaining.
  const timeline = [{ event: { type: "desktopShown" } }];
  for (let n = 1; n <= 6; n += 1) {
    timeline.push({ dt: 20000, progress: flagsUpTo(n) }, { event: CHAPTER_EVENT[n] });
  }
  timeline.push({ dt: 200000 });
  const result = runAndCheck(timeline, {});
  assert.deepEqual(startOrder(result), ALL_IDS);
  // With no hold, each Thought starts exactly at its Due_Time.
  for (const s of result.starts) assert.equal(s.t, s.dueAt, s.id);
});
