// Feature: hallowin-chapters-4-6-ending, Property 10: Late quests show once and only while relevant
// **Validates: Requirements 15.2, 15.5, 15.8, 15.9, 15.10**
//
// Timelines run through the shared harness (tests/questSim.js, unchanged) on a
// fake clock, with quest events passed through `entry.event`. The oracle reads
// the Chapter_Level and endingChosen from the trace progress of the show step,
// written from the Glossary, not from RELEVANCE or the engine.
//
// Progress changes are generated as tokens ("advance", "solve", "ending",
// "back") and turned into concrete progress entries by a walker that tracks
// the six chapter flags and endingChosen. They mostly move forward, with a few
// low-weight backward flips. A "solve" token advances one chapter and then
// sends that chapter's after-solve event, like the Desktop Success_Flow does.

import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { FILES, LATE_FILES } from "../src/game/files.js";
import { runTimeline, shownOrder } from "./questSim.js";

const FLAGS = Object.freeze([
  "chapter1Complete",
  "chapter2Complete",
  "chapter3Complete",
  "chapter4Complete",
  "chapter5Complete",
  "chapter6Complete",
]);
const STORY_FILE_IDS = Object.freeze([...FILES, ...LATE_FILES].map((file) => file.id));

const LATE_IDS = Object.freeze([
  "private-unlocked",
  "door-log",
  "door-log-unlocked",
  "trace-exe",
  "countdown-ended",
  "trace-unlocked",
  "send-evidence",
]);

// "complete" quests that need their own fileOpenedAfterSolve event (R15.9).
const FILE_TRIGGERED = Object.freeze({
  "private-unlocked": "Private/",
  "door-log-unlocked": "door_log.csv",
  "trace-unlocked": "trace.exe",
});

// --- oracle ---

// Model Chapter_Level from the Glossary: a flag counts only when exactly true
// and every earlier flag counts.
function modelLevel(progress) {
  let level = 0;
  for (const key of FLAGS) {
    if (progress[key] !== true) break;
    level += 1;
  }
  return level;
}

// When each late quest may show, from the Glossary meanings (R15.2, R15.5).
const SHOW_RULES = Object.freeze({
  "door-log": (p) => modelLevel(p) === 4, // chapter5Pending
  "trace-exe": (p) => modelLevel(p) === 5, // chapter6Pending
  "countdown-ended": (p) => modelLevel(p) === 5, // chapter6Pending
  "send-evidence": (p) => modelLevel(p) === 6 && p.endingChosen !== "A", // evidencePending
});

// Ids that occur more than once in a list.
function duplicates(ids) {
  return ids.filter((id, i) => ids.indexOf(id) !== i);
}

// Seq of the install or reload that started the page session holding `seq`.
function sessionStart(result, seq) {
  for (let i = seq; i >= 0; i -= 1) {
    const kind = result.trace[i].kind;
    if (kind === "install" || kind === "reload") return i;
  }
  return 0;
}

// The event sent by a timeline entry at a trace step, or null.
function stepEvent(entry) {
  if (entry.kind !== "step" || entry.input === null || typeof entry.input !== "object") return null;
  const event = entry.input.event;
  return event !== null && typeof event === "object" ? event : null;
}

function isFileOpenedStep(entry, fileId) {
  const event = stepEvent(entry);
  return (
    event !== null &&
    event.type === "fileOpenedAfterSolve" &&
    typeof event.fileId === "string" &&
    event.fileId === fileId
  );
}

function isCountdownEndedStep(entry) {
  const event = stepEvent(entry);
  return event !== null && event.type === "countdownEnded";
}

// True when a step in the page session of `seq`, up to `seq`, matches `pred`.
// The queue does not survive a reload, so the trigger must be in the same session.
function triggeredInSession(result, seq, pred) {
  const from = sessionStart(result, seq);
  return result.trace.slice(from, seq + 1).some(pred);
}

// Full Property 10 check on one harness result. Throws on a violation.
function checkLateQuests(result) {
  const order = shownOrder(result);
  assert.deepEqual(duplicates(order), [], `shown twice: ${JSON.stringify(order)}`);

  for (const show of result.log.filter((e) => e.type === "show")) {
    const progress = result.trace[show.seq].progress;

    const rule = SHOW_RULES[show.id];
    if (rule) {
      const level = modelLevel(progress);
      assert.ok(
        rule(progress),
        `${show.id} shown at seq=${show.seq} with level ${level}, endingChosen ${JSON.stringify(progress.endingChosen)}`,
      );
    }

    const fileId = FILE_TRIGGERED[show.id];
    if (fileId) {
      const found = triggeredInSession(result, show.seq, (entry) => isFileOpenedStep(entry, fileId));
      assert.ok(found, `${show.id} shown at seq=${show.seq} without fileOpenedAfterSolve("${fileId}")`);
    }

    if (show.id === "countdown-ended") {
      const found = triggeredInSession(result, show.seq, isCountdownEndedStep);
      assert.ok(found, `countdown-ended shown at seq=${show.seq} without countdownEnded`);
    }
  }
}

// --- generators ---

const dtArb = fc.oneof(
  { weight: 3, arbitrary: fc.constant(0) },
  { weight: 4, arbitrary: fc.integer({ min: 1, max: 500 }) },
  { weight: 4, arbitrary: fc.integer({ min: 501, max: 10_000 }) },
  { weight: 1, arbitrary: fc.integer({ min: 10_001, max: 70_000 }) },
);

// fileId values: every Story_File id, unknown strings, and non-strings.
const fileIdArb = fc.oneof(
  { weight: 8, arbitrary: fc.constantFrom(...STORY_FILE_IDS) },
  { weight: 2, arbitrary: fc.constantFrom("Private", "private/", "DOOR_LOG.CSV", "trace", "", "__proto__", "trace.exe ") },
  { weight: 1, arbitrary: fc.string({ maxLength: 8 }) },
  { weight: 1, arbitrary: fc.constantFrom(42, null, undefined, true, {}, ["trace.exe"]) },
);

const fileOpenedArb = fileIdArb.map((fileId) => ({ type: "fileOpenedAfterSolve", fileId }));

const eventArb = fc.oneof(
  { weight: 4, arbitrary: fc.constant({ type: "desktopShown" }) },
  { weight: 6, arbitrary: fileOpenedArb },
  { weight: 6, arbitrary: fc.constant({ type: "countdownEnded" }) },
  { weight: 2, arbitrary: fc.constant({ type: "dialogOpened" }) },
  { weight: 2, arbitrary: fc.constant({ type: "dialogClosed" }) },
  { weight: 1, arbitrary: fc.constant({ type: "wallpaperShown" }) }, // Atmosphere toast hold
  { weight: 1, arbitrary: fc.constant({ type: "wallpaperClosed" }) },
  { weight: 3, arbitrary: fc.constant({ type: "toastClosed" }) },
);

// One token. "advance", "solve", "ending" and "back" become progress entries in the walker.
const tokenArb = fc.oneof(
  { weight: 10, arbitrary: fc.record({ dt: dtArb, event: eventArb }) },
  { weight: 3, arbitrary: dtArb.map((dt) => ({ dt, keystroke: true })) },
  { weight: 1, arbitrary: dtArb.map((dt) => ({ dt, reload: true })) },
  { weight: 1, arbitrary: dtArb.map((dt) => ({ dt, reload: true, event: { type: "desktopShown" } })) },
  { weight: 3, arbitrary: dtArb.map((dt) => ({ dt, op: "advance" })) },
  { weight: 4, arbitrary: dtArb.map((dt) => ({ dt, op: "solve" })) },
  { weight: 2, arbitrary: fc.record({ dt: dtArb, op: fc.constant("ending"), ending: fc.constantFrom("B", "A") }) },
  {
    weight: 1,
    arbitrary: fc.record({
      dt: dtArb,
      op: fc.constant("back"),
      field: fc.constantFrom(...FLAGS, "endingChosen"),
    }),
  },
  { weight: 1, arbitrary: dtArb.map((dt) => ({ dt })) },
);

// The event the Desktop sends after solving the puzzle of a level.
const SOLVE_FILE = Object.freeze({
  2: "messages.db",
  3: "contacts.zip",
  4: "Private/",
  5: "door_log.csv",
  6: "trace.exe",
});
function solveEvent(level) {
  if (level <= 1) return { type: "diaryOpenedAfterSolve" };
  return { type: "fileOpenedAfterSolve", fileId: SOLVE_FILE[level] };
}

// Sets the next flag of the chain and returns the new level.
function advance(walker) {
  const level = modelLevel(walker);
  if (level < FLAGS.length) walker[FLAGS[level]] = true;
  return modelLevel(walker);
}

// Ending_Rank order: null < "B" < "A". Forward changes never lower it.
const ENDING_RANK = Object.freeze({ B: 1, A: 2 });
function rankOf(value) {
  return ENDING_RANK[value] || 0;
}

function startWalker(startLevel, startEnding) {
  const walker = { endingChosen: startEnding };
  FLAGS.forEach((key, i) => {
    walker[key] = i < startLevel;
  });
  return walker;
}

// Tokens -> questSim entries. Each progress entry carries all seven fields,
// so a reload that drops a field is repaired by the next progress entry.
function toTimeline(tokens, startLevel, startEnding) {
  const walker = startWalker(startLevel, startEnding);
  const timeline = [];
  for (const token of tokens) {
    if (token.op === "advance") {
      advance(walker);
      timeline.push({ dt: token.dt, progress: { ...walker } });
    } else if (token.op === "solve") {
      const level = advance(walker);
      timeline.push({ dt: token.dt, progress: { ...walker } });
      timeline.push({ dt: 50, event: solveEvent(level) });
    } else if (token.op === "ending") {
      if (rankOf(token.ending) > rankOf(walker.endingChosen)) walker.endingChosen = token.ending;
      timeline.push({ dt: token.dt, progress: { ...walker } });
    } else if (token.op === "back") {
      walker[token.field] = token.field === "endingChosen" ? null : false;
      timeline.push({ dt: token.dt, progress: { ...walker } });
    } else {
      timeline.push(token);
    }
  }
  return timeline;
}

// Ends the holds and lets queued ids get their chance.
const DRAIN_TAIL = Object.freeze([
  { event: { type: "dialogClosed" } },
  { event: { type: "wallpaperClosed" } },
  { dt: 100_000 },
]);

const caseArb = fc.record({
  startLevel: fc.oneof(
    { weight: 1, arbitrary: fc.integer({ min: 0, max: 2 }) },
    { weight: 2, arbitrary: fc.constant(3) },
    { weight: 2, arbitrary: fc.constant(4) },
    { weight: 4, arbitrary: fc.constant(5) },
    { weight: 1, arbitrary: fc.constant(6) },
  ),
  startEnding: fc.oneof(
    { weight: 4, arbitrary: fc.constant(null) },
    { weight: 1, arbitrary: fc.constantFrom("B", "A") },
  ),
  tokens: fc.array(tokenArb, { minLength: 1, maxLength: 40 }),
  drain: fc.boolean(),
});

// --- tests ---

test("Property 10: late quests show once and only while relevant", (t) => {
  const seen = { runs: 0, backFlips: 0, endingA: 0, lateDrops: 0 };
  for (const id of LATE_IDS) seen[id] = 0;

  fc.assert(
    fc.property(caseArb, ({ startLevel, startEnding, tokens, drain }) => {
      const entries = toTimeline(tokens, startLevel, startEnding);
      const timeline = drain ? [...entries, ...DRAIN_TAIL] : entries;
      const startProgress = startWalker(startLevel, startEnding);
      const result = runTimeline(timeline, { progress: startProgress });
      checkLateQuests(result);

      seen.runs += 1;
      const shown = new Set(shownOrder(result));
      for (const id of LATE_IDS) if (shown.has(id)) seen[id] += 1;
      if (tokens.some((tk) => tk.op === "back")) seen.backFlips += 1;
      if (result.trace.some((e) => e.progress.endingChosen === "A")) seen.endingA += 1;
      if (result.drops.some((d) => LATE_IDS.includes(d.id))) seen.lateDrops += 1;
    }),
    { numRuns: 300 },
  );

  // The generator must reach every late quest and exercise backward flips and Ending_A.
  t.diagnostic(JSON.stringify(seen));
  for (const id of LATE_IDS) assert.ok(seen[id] >= 10, `only ${seen[id]} runs showed ${id}`);
  assert.ok(seen.backFlips >= 20, `only ${seen.backFlips} runs had a backward flip`);
  assert.ok(seen.endingA >= 20, `only ${seen.endingA} runs reached endingChosen "A"`);
});

test("example: the late chain shows each quest once, in order", () => {
  const result = runTimeline(
    [
      { progress: { chapter4Complete: true } },
      { dt: 50, event: { type: "fileOpenedAfterSolve", fileId: "Private/" } },
      { dt: 20_000 },
      { progress: { chapter5Complete: true } },
      { dt: 50, event: { type: "fileOpenedAfterSolve", fileId: "door_log.csv" } },
      { dt: 20_000 },
      { event: { type: "countdownEnded" } },
      { dt: 10_000 },
      { progress: { chapter6Complete: true } },
      { dt: 50, event: { type: "fileOpenedAfterSolve", fileId: "trace.exe" } },
      { dt: 20_000 },
    ],
    { progress: startWalker(3, null) },
  );
  checkLateQuests(result);
  assert.deepEqual(shownOrder(result), LATE_IDS);
});

test("example: send-evidence catches up at level 6 only while endingChosen is not A", () => {
  const withB = runTimeline([{ event: { type: "desktopShown" } }, { dt: 10_000 }], {
    progress: { ...startWalker(6, "B"), shownQuestIds: ["trace-unlocked"] },
  });
  assert.deepEqual(shownOrder(withB), ["send-evidence"]);

  const withA = runTimeline(
    [
      { event: { type: "desktopShown" } },
      { dt: 50, event: { type: "fileOpenedAfterSolve", fileId: "trace.exe" } },
      { dt: 20_000 },
    ],
    { progress: startWalker(6, "A") },
  );
  checkLateQuests(withA);
  assert.deepEqual(shownOrder(withA), ["trace-unlocked"]);
});

test("the checker rejects late quests shown without their trigger", () => {
  const progress = { ...startWalker(5, null), shownQuestIds: [] };
  const fake = (id, event) => ({
    log: [{ t: 100, seq: 1, type: "show", id }],
    trace: [
      { kind: "install", input: null, progress },
      { kind: "step", input: { event }, progress },
    ],
  });
  assert.throws(
    () => checkLateQuests(fake("countdown-ended", { type: "desktopShown" })),
    /countdown-ended .* without countdownEnded/,
  );
  assert.throws(
    () => checkLateQuests(fake("door-log-unlocked", { type: "fileOpenedAfterSolve", fileId: "trace.exe" })),
    /door-log-unlocked .* without/,
  );
  assert.throws(() => checkLateQuests(fake("door-log", { type: "desktopShown" })), /door-log shown/);
});
