import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { RELEVANCE } from "../src/game/quests.js";
import { chapterLevel } from "../src/game/files.js";

// Feature: hallowin-chapters-2-3, Property 6: Relevance_Conditions never throw and keep their meanings over the chapter chain
// **Validates: Requirements 1.8, 9.2, 9.5, 9.7, 9.16, 9.17, 9.18, 9.19**

const FLAGS = ["chapter1Complete", "chapter2Complete", "chapter3Complete"];
const RELEVANCE_KEYS = ["chapter1Incomplete", "chapter1Complete", "chapter2Pending", "chapter3Pending", "chapter4Pending", "chapter5Pending", "chapter6Pending", "evidencePending", "note1Unlocked", "note2Unlocked", "note3Unlocked", "note4Unlocked", "note5Unlocked", "note6Unlocked", "note7Unlocked"];

// Reads one flag as "exactly true"; a throwing read counts as false.
function readTrue(progress, key) {
  try {
    return progress[key] === true;
  } catch {
    return false;
  }
}

// Model chain from the Glossary and R9.18, R9.19. A non-object is "nothing complete".
// Once a flag is false (or threw), every later flag is false.
function modelChain(progress) {
  if (progress === null || typeof progress !== "object") return { c1: false, c2: false, c3: false };
  const c1 = readTrue(progress, "chapter1Complete");
  const c2 = c1 && readTrue(progress, "chapter2Complete");
  const c3 = c2 && readTrue(progress, "chapter3Complete");
  return { c1, c2, c3 };
}

// --- Progress generator, same shape as the Property 1 generator ---

// Any value for a flag, with `true` weighted in so higher levels are reached.
const flagValueArb = fc.oneof(
  { weight: 3, arbitrary: fc.constant(true) },
  { weight: 1, arbitrary: fc.constantFrom(false, "true", 1, 0, null, undefined) },
  { weight: 2, arbitrary: fc.anything() },
);

// Records of arbitrary values for the three flags, any of them missing.
const recordArb = fc.record(
  { chapter1Complete: flagValueArb, chapter2Complete: flagValueArb, chapter3Complete: flagValueArb },
  { requiredKeys: [] },
);

// Each getter flag is absent, a value, or throws.
const flagSlotArb = fc.oneof(
  fc.record({ kind: fc.constant("throw") }),
  fc.record({ kind: fc.constant("value"), value: flagValueArb }),
  fc.record({ kind: fc.constant("absent") }),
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

// fast-check inspects generated values, which would trip throwing reads.
// So the generator yields descriptors (sentinels), and the throwing objects
// are built inside the property.
const progressArb = fc.oneof(
  fc.anything().map((value) => ({ kind: "plain", value })),
  recordArb.map((value) => ({ kind: "plain", value })),
  fc
    .tuple(flagSlotArb, flagSlotArb, flagSlotArb)
    .filter((slots) => slots.some((s) => s.kind === "throw"))
    .map((slots) => ({ kind: "getters", slots })),
  fc.constant({ kind: "throwAll" }),
);

function buildProgress(desc) {
  if (desc.kind === "getters") return makeGetterObject(desc.slots);
  if (desc.kind === "throwAll") return makeThrowAllProxy();
  return desc.value;
}

// Calls one Relevance_Condition; fails the property if it throws.
function callRelevance(name, progress) {
  let result;
  assert.doesNotThrow(() => {
    result = RELEVANCE[name](progress);
  }, `${name} threw`);
  assert.equal(typeof result, "boolean", `${name} must return a boolean`);
  return result;
}

test("Property 6: RELEVANCE has exactly the fifteen keys", () => {
  assert.deepEqual(Object.keys(RELEVANCE).sort(), [...RELEVANCE_KEYS].sort());
  for (const key of RELEVANCE_KEYS) assert.equal(typeof RELEVANCE[key], "function");
});

test("Property 6: Relevance_Conditions never throw and follow the chapter chain", () => {
  const levelsSeen = new Set();
  const kindsSeen = new Set();
  fc.assert(
    fc.property(progressArb, (desc) => {
      const progress = buildProgress(desc);
      const { c1, c2, c3 } = modelChain(progress);
      levelsSeen.add(Number(c1) + Number(c2) + Number(c3));
      kindsSeen.add(desc.kind);

      const got = {};
      for (const name of RELEVANCE_KEYS) got[name] = callRelevance(name, progress);

      assert.equal(got.chapter1Incomplete, !c1, "chapter1Incomplete");
      assert.equal(got.chapter1Complete, c1, "chapter1Complete");
      assert.equal(got.chapter2Pending, c1 && !c2, "chapter2Pending");
      assert.equal(got.chapter3Pending, c2 && !c3, "chapter3Pending");
      assert.equal(got.chapter4Pending, c3, "chapter4Pending");

      let level;
      assert.doesNotThrow(() => {
        level = chapterLevel(progress);
      });
      assert.equal(level, Number(c1) + Number(c2) + Number(c3), "files.js chapterLevel");
    }),
    { numRuns: 300 },
  );
  // The generator must reach every model level and every descriptor kind.
  assert.deepEqual([...levelsSeen].sort(), [0, 1, 2, 3]);
  assert.deepEqual([...kindsSeen].sort(), ["getters", "plain", "throwAll"]);
});
