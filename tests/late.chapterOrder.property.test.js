import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { getFileStatus, routeOpen, listFiles, listStoryFiles } from "../src/game/files.js";

// Feature: hallowin-chapters-4-6-ending, Property 1: Chapter order is never skipped
// **Validates: Requirements 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.12**

const FLAGS = [
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
];

const EARLY_IDS = ["mira_diary.txt", "messages.db", "contacts.zip", "note.txt"];
const LATE_IDS = ["Private/", "door_log.csv", "trace.exe", "send_evidence.exe"];
const STORY_IDS = [...EARLY_IDS, ...LATE_IDS];

// R1.5 table, indexed by the model level (0 to 6).
const U = "unlocked";
const L = "locked";
const N = "unavailable";
const STATUS_TABLE = {
  "note.txt": [U, U, U, U, U, U, U],
  "mira_diary.txt": [L, U, U, U, U, U, U],
  "messages.db": [N, L, U, U, U, U, U],
  "contacts.zip": [N, N, L, U, U, U, U],
  "Private/": [N, N, N, L, U, U, U],
  "door_log.csv": [N, N, N, N, L, U, U],
  "trace.exe": [N, N, N, N, N, L, U],
  "send_evidence.exe": [N, N, N, N, N, N, U],
};

// Catalog facts the Routes depend on (R1.2, R1.7 to R1.9).
const PUZZLE_IDS = {
  "mira_diary.txt": "chapter1",
  "messages.db": "chapter2",
  "contacts.zip": "chapter3",
  "note.txt": null,
  "Private/": "chapter4",
  "door_log.csv": "chapter5",
  "trace.exe": "chapter6",
  "send_evidence.exe": null,
};
const OPENS = {
  "mira_diary.txt": "notes",
  "messages.db": "notes",
  "contacts.zip": "contacts",
  "note.txt": "notes",
  "Private/": "notes",
  "door_log.csv": "notes",
  "trace.exe": "notes",
  "send_evidence.exe": "ending",
};
const LATE_CHAPTER = { "Private/": 4, "door_log.csv": 5, "trace.exe": 6, "send_evidence.exe": 6 };

// Reads one flag as "exactly true"; a throwing read counts as false.
function readTrue(progress, key) {
  try {
    return progress[key] === true;
  } catch {
    return false;
  }
}

// Model level from the Glossary: c1 = chapter1Complete === true,
// cN = c(N-1) && chapterNComplete === true. A non-object completes nothing.
// Short-circuit: once a flag is false (or threw), every later flag is false.
function modelLevel(progress) {
  if (progress === null || typeof progress !== "object") return 0;
  let level = 0;
  let chain = true;
  for (const key of FLAGS) {
    chain = chain && readTrue(progress, key);
    if (chain) level += 1;
  }
  return level;
}

// Any value for a flag, with `true` weighted in.
const flagValueArb = fc.oneof(
  { weight: 3, arbitrary: fc.constant(true) },
  { weight: 1, arbitrary: fc.constantFrom(false, "true", 1, 0, null, undefined) },
  { weight: 2, arbitrary: fc.anything() },
);
// Any value except exactly `true`, used to break the chain at a chosen place.
const notTrueArb = fc.oneof(
  fc.constantFrom(false, "true", 1, 0, null, undefined),
  fc.anything().filter((v) => v !== true),
);

const flagRecordModel = Object.fromEntries(FLAGS.map((k) => [k, flagValueArb]));

// Records of arbitrary values for the six flags, any of them missing.
const recordArb = fc.record(flagRecordModel, { requiredKeys: [] });

// Records that reach a chosen level: flags 1..n true, flag n+1 not true,
// later flags arbitrary (so later flags without earlier ones are common).
const chainRecordArb = fc
  .tuple(fc.integer({ min: 0, max: 6 }), notTrueArb, fc.record(flagRecordModel, { requiredKeys: [] }))
  .map(([n, breaker, rest]) => {
    const obj = { ...rest };
    for (let i = 0; i < n; i += 1) obj[FLAGS[i]] = true;
    if (n < 6) obj[FLAGS[n]] = breaker;
    return obj;
  });

// Getter slots: each flag is absent, a value, or throws.
const flagSlotArb = fc.oneof(
  fc.record({ kind: fc.constant("throw") }),
  fc.record({ kind: fc.constant("value"), value: flagValueArb }),
  fc.record({ kind: fc.constant("absent") }),
);
const TRUE_SLOT = { kind: "value", value: true };

// Any subset of throwing getters, plus chains of `true` getters that end in a throw.
const getterSlotsArb = fc.oneof(
  fc
    .array(flagSlotArb, { minLength: 6, maxLength: 6 })
    .filter((slots) => slots.some((s) => s.kind === "throw")),
  fc
    .tuple(fc.integer({ min: 0, max: 5 }), fc.array(flagSlotArb, { minLength: 6, maxLength: 6 }))
    .map(([n, slots]) => slots.map((s, i) => (i < n ? TRUE_SLOT : i === n ? { kind: "throw" } : s))),
);

function makeGetterObject(slots) {
  const obj = {};
  slots.forEach((slot, i) => {
    if (slot.kind === "absent") return;
    Object.defineProperty(obj, FLAGS[i], {
      enumerable: true,
      get() {
        if (slot.kind === "throw") throw new Error(`boom ${FLAGS[i]}`);
        return slot.value;
      },
    });
  });
  return obj;
}

// A Proxy whose every trap throws.
function makeThrowAllProxy() {
  const handler = new Proxy(
    {},
    {
      get() {
        return () => {
          throw new Error("trap");
        };
      },
    },
  );
  return new Proxy({}, handler);
}

// fast-check inspects generated values (clone symbol, printing), which would
// trip the throwing reads. So the generator yields descriptors, and the
// throwing objects are built inside the property.
const progressArb = fc.oneof(
  fc.anything().map((value) => ({ kind: "plain", value })),
  recordArb.map((value) => ({ kind: "plain", value })),
  chainRecordArb.map((value) => ({ kind: "plain", value })),
  getterSlotsArb.map((slots) => ({ kind: "getters", slots })),
  fc.constant({ kind: "throwAll" }),
);

function buildProgress(desc) {
  if (desc.kind === "getters") return makeGetterObject(desc.slots);
  if (desc.kind === "throwAll") return makeThrowAllProxy();
  return desc.value;
}

// The Route that R1.7 to R1.10 require for a status.
function expectedRoute(id, status) {
  if (status === "locked") return { kind: "puzzle", puzzleId: PUZZLE_IDS[id], fileId: id };
  if (status === "unlocked") return { kind: OPENS[id], fileId: id };
  return { kind: "unavailable", fileId: id };
}

test("Property 1: chapter order is never skipped for any Progress", () => {
  const levelsSeen = new Set();
  fc.assert(
    fc.property(progressArb, (desc) => {
      const progress = buildProgress(desc);
      const level = modelLevel(progress);
      levelsSeen.add(level);

      for (const id of STORY_IDS) {
        let status;
        let route;
        assert.doesNotThrow(() => {
          status = getFileStatus(id, progress);
        });
        assert.equal(status, STATUS_TABLE[id][level], `${id} at level ${level}`);
        assert.doesNotThrow(() => {
          route = routeOpen(id, progress);
        });
        assert.deepEqual(route, expectedRoute(id, status), `route ${id} at level ${level}`);
      }

      let early;
      let story;
      assert.doesNotThrow(() => {
        early = listFiles(progress);
      });
      assert.doesNotThrow(() => {
        story = listStoryFiles(progress);
      });
      assert.deepEqual(early.map((f) => f.id), EARLY_IDS);
      assert.deepEqual(story.map((f) => f.id), STORY_IDS);
      for (const entry of [...early, ...story]) {
        assert.equal(entry.status, STATUS_TABLE[entry.id][level], `listed ${entry.id} at level ${level}`);
      }

      // A Late_File is never offered before the earlier chapter, nor opened before its own.
      for (const entry of story) {
        if (!LATE_IDS.includes(entry.id)) continue;
        const chapter = LATE_CHAPTER[entry.id];
        if (level < chapter - 1) assert.equal(entry.status, "unavailable", `${entry.id} at level ${level}`);
        if (level < chapter) assert.notEqual(entry.status, "unlocked", `${entry.id} at level ${level}`);
      }
      assert.notEqual(getFileStatus("send_evidence.exe", progress), "locked");
    }),
    { numRuns: 300 },
  );
  // The generator must reach every model level.
  assert.deepEqual([...levelsSeen].sort(), [0, 1, 2, 3, 4, 5, 6]);
});

test("Property 1: a throw-all Proxy and skipped chapters unlock nothing late", () => {
  const proxy = makeThrowAllProxy();
  assert.equal(modelLevel(proxy), 0);
  for (const id of STORY_IDS) {
    assert.equal(getFileStatus(id, proxy), STATUS_TABLE[id][0]);
    assert.deepEqual(routeOpen(id, proxy), expectedRoute(id, STATUS_TABLE[id][0]));
  }

  // Later flags set without chapter 4 never unlock or offer the later files.
  const skipped = {
    chapter1Complete: true, chapter2Complete: true, chapter3Complete: true,
    chapter4Complete: false, chapter5Complete: true, chapter6Complete: true,
  };
  assert.equal(getFileStatus("Private/", skipped), "locked");
  assert.equal(getFileStatus("door_log.csv", skipped), "unavailable");
  assert.equal(getFileStatus("trace.exe", skipped), "unavailable");
  assert.equal(getFileStatus("send_evidence.exe", skipped), "unavailable");
});
