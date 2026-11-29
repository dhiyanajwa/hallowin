// Feature: hallowin-chapters-2-3, Property 7: Chapter quests show once, in order, and only when relevant
// **Validates: Requirements 9.2, 9.5, 9.7, 9.8, 9.9**
//
// Timelines run through the shared harness (tests/questSim.js, unchanged) on a
// fake clock. The oracle reads the chapter chain from the trace progress of the
// show step, written from the Glossary, not from RELEVANCE or the engine.
//
// Progress changes are generated as tokens ("advance", "solve", "back") and
// turned into concrete progress entries by a walker that tracks the three
// flags, so they mostly move forward, with a few low-weight backward flips.
// A "solve" token advances one chapter and then sends that chapter's
// after-solve event, like the Desktop Success_Flow does.

import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { FILES } from "../src/game/files.js";
import { runTimeline, shownOrder } from "./questSim.js";

const FLAGS = Object.freeze(["chapter1Complete", "chapter2Complete", "chapter3Complete"]);
const FILE_IDS = Object.freeze(FILES.map((file) => file.id));

// "complete" quests that need their own fileOpenedAfterSolve event (R9.8, R9.9).
const FILE_TRIGGERED = Object.freeze({
  "messages-unlocked": "messages.db",
  "contacts-unlocked": "contacts.zip",
});

// --- oracle ---

// Model chain from the Glossary: a flag counts only when exactly true and
// every earlier flag counts.
function modelChain(progress) {
  const c1 = progress.chapter1Complete === true;
  const c2 = c1 && progress.chapter2Complete === true;
  const c3 = c2 && progress.chapter3Complete === true;
  return { c1, c2, c3 };
}

// When each chapter quest may show, from R9.2, R9.5, R9.7.
const SHOW_RULES = Object.freeze({
  "messages-db": ({ c1, c2 }) => c1 && !c2, // chapter2Pending
  "contacts-zip": ({ c2, c3 }) => c2 && !c3, // chapter3Pending
  "private-folder": ({ c3 }) => c3, // chapter4Pending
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

// True when trace entry `entry` is a step for fileOpenedAfterSolve(fileId).
function isFileOpenedStep(entry, fileId) {
  if (entry.kind !== "step" || entry.input === null || typeof entry.input !== "object") return false;
  const event = entry.input.event;
  return (
    event !== null &&
    typeof event === "object" &&
    event.type === "fileOpenedAfterSolve" &&
    typeof event.fileId === "string" &&
    event.fileId === fileId
  );
}

// Full Property 7 check on one harness result. Throws on a violation.
function checkChapterQuests(result) {
  const order = shownOrder(result);
  assert.deepEqual(duplicates(order), [], `shown twice: ${JSON.stringify(order)}`);

  for (const show of result.log.filter((e) => e.type === "show")) {
    const progress = result.trace[show.seq].progress;

    const rule = SHOW_RULES[show.id];
    if (rule) {
      const chain = modelChain(progress);
      assert.ok(rule(chain), `${show.id} shown at seq=${show.seq} with chain ${JSON.stringify(chain)}`);
    }

    // The queue does not survive a reload, so the event must be in the same page session.
    const fileId = FILE_TRIGGERED[show.id];
    if (fileId) {
      const from = sessionStart(result, show.seq);
      const found = result.trace
        .slice(from, show.seq + 1)
        .some((entry) => isFileOpenedStep(entry, fileId));
      assert.ok(found, `${show.id} shown at seq=${show.seq} without fileOpenedAfterSolve("${fileId}")`);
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

// fileId values: catalog ids, unknown strings, and non-strings.
const fileIdArb = fc.oneof(
  { weight: 6, arbitrary: fc.constantFrom(...FILE_IDS) },
  { weight: 2, arbitrary: fc.constantFrom("MESSAGES.DB", "messages", "", "__proto__", "contacts.zip ") },
  { weight: 1, arbitrary: fc.string({ maxLength: 8 }) },
  { weight: 2, arbitrary: fc.constantFrom(42, null, undefined, true, {}, ["messages.db"]) },
);

const fileOpenedArb = fileIdArb.map((fileId) => ({ type: "fileOpenedAfterSolve", fileId }));

const eventArb = fc.oneof(
  { weight: 4, arbitrary: fc.constant({ type: "desktopShown" }) },
  { weight: 2, arbitrary: fc.constant({ type: "diaryOpenedAfterSolve" }) },
  { weight: 6, arbitrary: fileOpenedArb },
  { weight: 1, arbitrary: fc.constant({ type: "fileOpenedAfterSolve" }) }, // no fileId
  { weight: 2, arbitrary: fc.constant({ type: "dialogOpened" }) },
  { weight: 2, arbitrary: fc.constant({ type: "dialogClosed" }) },
  { weight: 1, arbitrary: fc.constant({ type: "wallpaperShown" }) },
  { weight: 1, arbitrary: fc.constant({ type: "wallpaperClosed" }) },
  { weight: 3, arbitrary: fc.constant({ type: "toastClosed" }) },
);

// One token. "advance", "solve" and "back" become progress entries in the walker.
const tokenArb = fc.oneof(
  { weight: 10, arbitrary: fc.record({ dt: dtArb, event: eventArb }) },
  { weight: 3, arbitrary: dtArb.map((dt) => ({ dt, keystroke: true })) },
  { weight: 1, arbitrary: dtArb.map((dt) => ({ dt, reload: true })) },
  {
    weight: 1,
    arbitrary: dtArb.map((dt) => ({ dt, reload: true, event: { type: "desktopShown" } })),
  },
  { weight: 3, arbitrary: dtArb.map((dt) => ({ dt, op: "advance" })) },
  { weight: 4, arbitrary: dtArb.map((dt) => ({ dt, op: "solve" })) },
  { weight: 1, arbitrary: fc.record({ dt: dtArb, op: fc.constant("back"), flag: fc.constantFrom(...FLAGS) }) },
  { weight: 1, arbitrary: dtArb.map((dt) => ({ dt })) },
);

// The event the Desktop sends after solving the puzzle of a level.
function solveEvent(level) {
  if (level <= 1) return { type: "diaryOpenedAfterSolve" };
  if (level === 2) return { type: "fileOpenedAfterSolve", fileId: "messages.db" };
  return { type: "fileOpenedAfterSolve", fileId: "contacts.zip" };
}

function levelOf(flags) {
  const { c1, c2, c3 } = modelChain(flags);
  return Number(c1) + Number(c2) + Number(c3);
}

// Sets the next flag of the chain and returns the new level.
function advance(flags) {
  const level = levelOf(flags);
  if (level < FLAGS.length) flags[FLAGS[level]] = true;
  return levelOf(flags);
}

// Tokens -> questSim entries. Each progress entry carries all three flags,
// so a reload that drops a flag is repaired by the next progress entry.
function toTimeline(tokens, startLevel) {
  const flags = {};
  FLAGS.forEach((key, i) => {
    flags[key] = i < startLevel;
  });
  const timeline = [];
  for (const token of tokens) {
    if (token.op === "advance") {
      advance(flags);
      timeline.push({ dt: token.dt, progress: { ...flags } });
    } else if (token.op === "solve") {
      const level = advance(flags);
      timeline.push({ dt: token.dt, progress: { ...flags } });
      timeline.push({ dt: 50, event: solveEvent(level) });
    } else if (token.op === "back") {
      flags[token.flag] = false;
      timeline.push({ dt: token.dt, progress: { ...flags } });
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
    { weight: 3, arbitrary: fc.constant(0) },
    { weight: 2, arbitrary: fc.constant(1) },
    { weight: 1, arbitrary: fc.integer({ min: 2, max: 3 }) },
  ),
  tokens: fc.array(tokenArb, { minLength: 1, maxLength: 40 }),
  drain: fc.boolean(),
});

function startProgress(startLevel) {
  const progress = {};
  FLAGS.forEach((key, i) => {
    progress[key] = i < startLevel;
  });
  return progress;
}

// --- tests ---

test("Property 7: chapter quests show once, in order, and only when relevant", (t) => {
  const NEW_IDS = ["messages-db", "messages-unlocked", "contacts-zip", "contacts-unlocked", "private-folder"];
  const seen = { runs: 0, backFlips: 0, newDrops: 0 };
  for (const id of NEW_IDS) seen[id] = 0;

  fc.assert(
    fc.property(caseArb, ({ startLevel, tokens, drain }) => {
      const entries = toTimeline(tokens, startLevel);
      const timeline = drain ? [...entries, ...DRAIN_TAIL] : entries;
      const result = runTimeline(timeline, { progress: startProgress(startLevel) });
      checkChapterQuests(result);

      seen.runs += 1;
      const shown = new Set(shownOrder(result));
      for (const id of NEW_IDS) if (shown.has(id)) seen[id] += 1;
      if (tokens.some((tk) => tk.op === "back")) seen.backFlips += 1;
      if (result.drops.some((d) => NEW_IDS.includes(d.id))) seen.newDrops += 1;
    }),
    { numRuns: 300 },
  );

  // The generator must reach every chapter quest and exercise backward flips.
  t.diagnostic(JSON.stringify(seen));
  for (const id of NEW_IDS) assert.ok(seen[id] >= 10, `only ${seen[id]} runs showed ${id}`);
  assert.ok(seen.backFlips >= 20, `only ${seen.backFlips} runs had a backward flip`);
});

test("example: the full chapter chain shows each quest once, in order", () => {
  const result = runTimeline(
    [
      { event: { type: "desktopShown" } }, // catch-up: messages-db at level 1
      { dt: 9_000 },
      { progress: { chapter2Complete: true } },
      { dt: 50, event: { type: "fileOpenedAfterSolve", fileId: "messages.db" } },
      { dt: 20_000 },
      { progress: { chapter3Complete: true } },
      { dt: 50, event: { type: "fileOpenedAfterSolve", fileId: "contacts.zip" } },
      { dt: 20_000 },
    ],
    { progress: { chapter1Complete: true } },
  );
  checkChapterQuests(result);
  assert.deepEqual(shownOrder(result), [
    "messages-db",
    "messages-unlocked",
    "contacts-zip",
    "contacts-unlocked",
    "private-folder",
  ]);
});

test("the checker rejects a complete quest shown without its own file event", () => {
  const progress = { chapter1Complete: true, chapter2Complete: true, shownQuestIds: [] };
  const fakeResult = {
    log: [{ t: 100, seq: 1, type: "show", id: "messages-unlocked" }],
    trace: [
      { kind: "install", input: null, progress },
      {
        kind: "step",
        input: { event: { type: "fileOpenedAfterSolve", fileId: "contacts.zip" } },
        progress,
      },
    ],
  };
  assert.throws(() => checkChapterQuests(fakeResult), /messages-unlocked .* without/);
});
